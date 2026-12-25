import crypto from "node:crypto";
import { prisma } from "./prisma";
import {
  canTransition,
  transitionOrder,
  type OrderStatus,
} from "./state-machine";
import {
  commitWebpayTransaction,
  createWebpayTransaction,
  refundWebpayTransaction,
  type WebpayCommitResponse,
} from "./webpay";
import { verifyWebhookSignature } from "./webhook-security";
import { formatChileanRut, validateChileanRut } from "./format";

export type PaymentProvider = "WEBPAY_PLUS" | "MERCADOPAGO_SIM";

export interface CreateOrderInput {
  customerName: string;
  customerEmail: string;
  customerRut?: string;
  provider: PaymentProvider;
  forceSimulated?: boolean;
  items: Array<{
    productId: string;
    quantity: number;
  }>;
}

/**
 * Genera un `buyOrder` único de máximo 26 caracteres (restricción oficial de Webpay Plus).
 */
export function generateBuyOrder(): string {
  const now = new Date();
  const yymmdd = now.toISOString().slice(2, 10).replace(/-/g, "");
  const rand = crypto.randomBytes(4).toString("hex").toUpperCase();
  return `PF${yymmdd}-${rand}`; // 17 chars <= 26
}

export function calculateChileanVat(totalClp: number): {
  subtotalClp: number;
  taxClp: number;
  totalClp: number;
} {
  const subtotalClp = Math.round(totalClp / 1.19);
  const taxClp = totalClp - subtotalClp;
  return { subtotalClp, taxClp, totalClp };
}

export async function createOrderAndInitiatePayment(
  input: CreateOrderInput,
  appBaseUrl: string
) {
  if (!input.items.length) {
    throw new Error("El carrito debe contener al menos un producto.");
  }

  let normalizedRut: string | null = null;
  if (input.customerRut && input.customerRut.trim().length > 0) {
    if (!validateChileanRut(input.customerRut)) {
      throw new Error("El RUT chileno ingresado no es válido (Módulo 11).");
    }
    normalizedRut = formatChileanRut(input.customerRut);
  }

  const productIds = [...new Set(input.items.map((i) => i.productId))];
  const products = await prisma.product.findMany({
    where: { id: { in: productIds }, active: true },
  });

  const productMap = new Map(products.map((p) => [p.id, p]));

  const lineItems = input.items.map((item) => {
    const product = productMap.get(item.productId);
    if (!product) {
      throw new Error(`Producto no encontrado o inactivo: ${item.productId}`);
    }
    if (item.quantity <= 0 || !Number.isInteger(item.quantity)) {
      throw new Error(`Cantidad inválida para ${product.name}`);
    }
    if (product.stock < item.quantity) {
      throw new Error(
        `Stock insuficiente para ${product.name} (disponible: ${product.stock})`
      );
    }
    return {
      productId: product.id,
      sku: product.sku,
      name: product.name,
      unitPriceClp: product.priceClp,
      quantity: item.quantity,
      lineTotalClp: product.priceClp * item.quantity,
    };
  });

  const totalClp = lineItems.reduce((sum, li) => sum + li.lineTotalClp, 0);
  const { subtotalClp, taxClp } = calculateChileanVat(totalClp);
  const buyOrder = generateBuyOrder();
  const sessionId = `sess-${crypto.randomBytes(6).toString("hex")}`;

  // 1. Crear orden en estado CREATED
  const createdOrder = await prisma.order.create({
    data: {
      buyOrder,
      sessionId,
      customerName: input.customerName.trim(),
      customerEmail: input.customerEmail.trim().toLowerCase(),
      customerRut: normalizedRut,
      status: "CREATED",
      provider: input.provider,
      subtotalClp,
      taxClp,
      totalClp,
      items: { create: lineItems },
      events: {
        create: {
          fromStatus: null,
          toStatus: "CREATED",
          actor: "CUSTOMER",
          reason: `Orden creada (${lineItems.length} ítem(s), total $${totalClp.toLocaleString("es-CL")} CLP)`,
        },
      },
    },
  });

  // 2. Iniciar transacción con Transbank Webpay Plus Sandbox (o Simulador)
  const cleanBase = appBaseUrl.replace(/\/+$/, "");
  const returnUrl = `${cleanBase}/api/payments/webpay/return`;

  let externalToken: string;
  let paymentUrl: string;
  let mode: "SANDBOX" | "SIMULATED" = "SANDBOX";
  let fallbackReason: string | null = null;

  if (input.provider === "WEBPAY_PLUS" && !input.forceSimulated) {
    try {
      const tbkRes = await createWebpayTransaction({
        buyOrder,
        sessionId,
        amount: totalClp,
        returnUrl,
      });
      externalToken = tbkRes.token;
      paymentUrl = tbkRes.url;
      mode = "SANDBOX";
    } catch (err) {
      // Fallback elegante al simulador local si no hay conectividad al sandbox de Transbank
      externalToken = `sim_tbk_${crypto.randomBytes(12).toString("hex")}`;
      paymentUrl = `${cleanBase}/sandbox/webpay`;
      mode = "SIMULATED";
      fallbackReason =
        err instanceof Error ? err.message : "Sandbox Transbank no disponible";
    }
  } else {
    externalToken = `sim_${input.provider.toLowerCase()}_${crypto
      .randomBytes(12)
      .toString("hex")}`;
    paymentUrl = `${cleanBase}/sandbox/webpay`;
    mode = "SIMULATED";
  }

  // 3. Registrar PaymentTransaction y transicionar CREATED -> PENDING_PAYMENT
  const updatedOrder = await prisma.$transaction(async (tx) => {
    await tx.paymentTransaction.create({
      data: {
        orderId: createdOrder.id,
        provider: input.provider,
        mode,
        externalToken,
        paymentUrl,
        status: "INITIATED",
        amountClp: totalClp,
      },
    });

    return transitionOrder(tx, {
      orderId: createdOrder.id,
      toStatus: "PENDING_PAYMENT",
      actor: "SYSTEM",
      reason:
        mode === "SANDBOX"
          ? "Transacción iniciada en Transbank Webpay Plus (Sandbox REST v1.2)"
          : fallbackReason
            ? `Fallback a simulador local Webpay (${fallbackReason})`
            : `Transacción iniciada en modo simulado (${input.provider})`,
      metadata: {
        provider: input.provider,
        mode,
        externalToken,
      },
    });
  });

  return {
    order: updatedOrder,
    payment: {
      provider: input.provider,
      mode,
      token: externalToken,
      url: paymentUrl,
      returnUrl,
      fallbackReason,
    },
  };
}

export interface WebpayReturnParams {
  tokenWs?: string | null;
  tbkToken?: string | null;
  tbkOrdenCompra?: string | null;
  tbkIdSesion?: string | null;
  simulatedOutcome?: "AUTHORIZED" | "REJECTED" | null;
  simulatedCardLast4?: string | null;
  simulatedPaymentType?: string | null;
}

/**
 * Procesa los 4 escenarios reales de retorno de Transbank Webpay Plus de forma idempotente:
 * 1. Flujo normal (`token_ws` presente sin `TBK_TOKEN`): ejecuta commit en Transbank.
 * 2. Usuario anula en formulario (`TBK_TOKEN` presente sin `token_ws`): marca ABORTED.
 * 3. Timeout en formulario (`TBK_ORDEN_COMPRA` sin tokens): marca EXPIRED.
 * 4. Error de pago (ambos tokens presentes): marca FAILED.
 */
export async function handleWebpayReturn(params: WebpayReturnParams) {
  const { tokenWs, tbkToken, tbkOrdenCompra } = params;

  // Escenario 4: Error (vienen ambos tokens)
  if (tokenWs && tbkToken) {
    const txRecord = await prisma.paymentTransaction.findUnique({
      where: { externalToken: tokenWs },
      include: { order: true },
    });
    if (!txRecord) {
      return { outcome: "NOT_FOUND" as const, order: null };
    }
    if (txRecord.order.status !== "PENDING_PAYMENT") {
      return {
        outcome: "ALREADY_PROCESSED" as const,
        order: await getOrderDetail(txRecord.orderId),
      };
    }

    const order = await prisma.$transaction(async (tx) => {
      await tx.paymentTransaction.update({
        where: { id: txRecord.id },
        data: { status: "ERROR" },
      });
      return transitionOrder(tx, {
        orderId: txRecord.orderId,
        toStatus: "FAILED",
        actor: "WEBPAY_CALLBACK",
        reason: "Webpay retornó error de flujo (token_ws + TBK_TOKEN)",
      });
    });

    return { outcome: "FAILED" as const, order };
  }

  // Escenario 2: Usuario abortó el pago en Webpay (`TBK_TOKEN` sin `token_ws`)
  if (!tokenWs && tbkToken) {
    const txRecord = await prisma.paymentTransaction.findUnique({
      where: { externalToken: tbkToken },
      include: { order: true },
    });
    if (!txRecord) {
      return { outcome: "NOT_FOUND" as const, order: null };
    }
    if (txRecord.order.status !== "PENDING_PAYMENT") {
      return {
        outcome: "ALREADY_PROCESSED" as const,
        order: await getOrderDetail(txRecord.orderId),
      };
    }

    const order = await prisma.$transaction(async (tx) => {
      await tx.paymentTransaction.update({
        where: { id: txRecord.id },
        data: { status: "ABORTED" },
      });
      return transitionOrder(tx, {
        orderId: txRecord.orderId,
        toStatus: "ABORTED",
        actor: "WEBPAY_CALLBACK",
        reason: "Pago anulado por el tarjetahabiente en Webpay (TBK_TOKEN)",
        metadata: { tbkToken, tbkOrdenCompra },
      });
    });

    return { outcome: "ABORTED" as const, order };
  }

  // Escenario 3: Timeout en formulario Webpay (`TBK_ORDEN_COMPRA` sin tokens)
  if (!tokenWs && !tbkToken && tbkOrdenCompra) {
    const existingOrder = await prisma.order.findUnique({
      where: { buyOrder: tbkOrdenCompra },
    });
    if (!existingOrder) {
      return { outcome: "NOT_FOUND" as const, order: null };
    }
    if (existingOrder.status !== "PENDING_PAYMENT") {
      return {
        outcome: "ALREADY_PROCESSED" as const,
        order: await getOrderDetail(existingOrder.id),
      };
    }

    const order = await prisma.$transaction((tx) =>
      transitionOrder(tx, {
        orderId: existingOrder.id,
        toStatus: "EXPIRED",
        actor: "WEBPAY_CALLBACK",
        reason: "Tiempo de espera agotado en formulario Webpay (timeout)",
        metadata: { tbkOrdenCompra },
      })
    );

    return { outcome: "EXPIRED" as const, order };
  }

  // Escenario 1: Flujo normal (`token_ws` presente)
  if (!tokenWs) {
    return { outcome: "INVALID_PARAMS" as const, order: null };
  }

  const txRecord = await prisma.paymentTransaction.findUnique({
    where: { externalToken: tokenWs },
    include: { order: { include: { items: true } } },
  });

  if (!txRecord) {
    return { outcome: "NOT_FOUND" as const, order: null };
  }

  // Idempotencia en callback: si el usuario recarga la URL de retorno, no volvemos a hacer commit
  if (txRecord.order.status !== "PENDING_PAYMENT") {
    return {
      outcome: "ALREADY_PROCESSED" as const,
      order: await getOrderDetail(txRecord.orderId),
    };
  }

  let commitData: WebpayCommitResponse;

  if (txRecord.mode === "SANDBOX") {
    commitData = await commitWebpayTransaction(tokenWs);
  } else {
    const approved = params.simulatedOutcome !== "REJECTED";
    commitData = {
      vci: approved ? "TSY" : "TSN",
      amount: txRecord.amountClp,
      status: approved ? "AUTHORIZED" : "FAILED",
      buy_order: txRecord.order.buyOrder,
      session_id: txRecord.order.sessionId,
      card_detail: { card_number: params.simulatedCardLast4 || "6623" },
      authorization_code: approved
        ? String(Math.floor(100000 + Math.random() * 899999))
        : undefined,
      payment_type_code: params.simulatedPaymentType || "VN",
      response_code: approved ? 0 : -1,
      installments_number: 0,
      transaction_date: new Date().toISOString(),
    };
  }

  const isAuthorized =
    commitData.response_code === 0 && commitData.status === "AUTHORIZED";

  const order = await prisma.$transaction(async (tx) => {
    await tx.paymentTransaction.update({
      where: { id: txRecord.id },
      data: {
        status: isAuthorized ? "AUTHORIZED" : "REJECTED",
        authorizationCode: commitData.authorization_code ?? null,
        responseCode: commitData.response_code,
        paymentTypeCode: commitData.payment_type_code ?? null,
        installmentsNumber: commitData.installments_number ?? 0,
        cardLast4: commitData.card_detail?.card_number ?? null,
        vci: commitData.vci ?? null,
        rawResponseJson: JSON.stringify(commitData),
        committedAt: new Date(),
      },
    });

    if (isAuthorized) {
      // Descontar stock de forma segura
      for (const item of txRecord.order.items) {
        await tx.product.updateMany({
          where: { id: item.productId, stock: { gte: item.quantity } },
          data: { stock: { decrement: item.quantity } },
        });
      }
    }

    return transitionOrder(tx, {
      orderId: txRecord.orderId,
      toStatus: isAuthorized ? "AUTHORIZED" : "FAILED",
      actor: "WEBPAY_CALLBACK",
      reason: isAuthorized
        ? `Commit Webpay autorizado (auth=${commitData.authorization_code ?? "N/A"}, tipo=${commitData.payment_type_code ?? "N/A"})`
        : `Commit Webpay rechazado (response_code=${commitData.response_code}, status=${commitData.status})`,
      metadata: {
        responseCode: commitData.response_code,
        authorizationCode: commitData.authorization_code,
        cardLast4: commitData.card_detail?.card_number,
        vci: commitData.vci,
      },
    });
  });

  return {
    outcome: isAuthorized ? ("AUTHORIZED" as const) : ("FAILED" as const),
    order,
  };
}

export interface IncomingWebhookPayload {
  id: string;
  type:
    | "payment.authorized"
    | "payment.rejected"
    | "payment.aborted"
    | "payment.refunded";
  provider?: PaymentProvider;
  buyOrder: string;
  amountClp?: number;
  authorizationCode?: string;
  cardLast4?: string;
  paymentTypeCode?: string;
}

const WEBHOOK_EVENT_TO_STATUS: Record<
  IncomingWebhookPayload["type"],
  OrderStatus
> = {
  "payment.authorized": "AUTHORIZED",
  "payment.rejected": "FAILED",
  "payment.aborted": "ABORTED",
  "payment.refunded": "REFUNDED",
};

/**
 * Procesa webhooks firmados (HMAC-SHA256) con:
 * 1. Verificación criptográfica + ventana anti-replay.
 * 2. Deduplicación estricta por `eventId` (entrega at-least-once segura).
 * 3. Protección de máquina de estados contra eventos fuera de orden.
 */
export async function processSignedWebhook(params: {
  rawBody: string;
  signatureHeader: string | null;
}) {
  const verification = verifyWebhookSignature(
    params.rawBody,
    params.signatureHeader
  );

  let parsed: Partial<IncomingWebhookPayload>;
  try {
    parsed = JSON.parse(params.rawBody) as Partial<IncomingWebhookPayload>;
  } catch {
    return {
      httpStatus: 400,
      status: "ERROR" as const,
      message: "JSON de webhook inválido",
    };
  }

  const eventId = parsed.id?.trim() || `evt_invalid_${Date.now()}`;
  const eventType = parsed.type || "payment.authorized";
  const provider = parsed.provider || "MERCADOPAGO_SIM";
  const buyOrder = parsed.buyOrder?.trim() || null;

  if (!verification.valid) {
    // Registrar intento rechazado (si el eventId no existía ya)
    await prisma.webhookEvent
      .create({
        data: {
          eventId: `${eventId}_sigfail_${Date.now()}`,
          provider,
          eventType,
          buyOrder,
          signatureValid: false,
          status: "REJECTED_SIGNATURE",
          payloadJson: params.rawBody,
          errorMessage: verification.reason,
        },
      })
      .catch(() => {});

    return {
      httpStatus: 401,
      status: "REJECTED_SIGNATURE" as const,
      message: verification.reason || "Firma de webhook inválida",
    };
  }

  if (!parsed.id || !parsed.type || !buyOrder) {
    return {
      httpStatus: 400,
      status: "ERROR" as const,
      message: "Faltan campos obligatorios en el webhook (id, type, buyOrder)",
    };
  }

  // Deduplicación por eventId
  const existingEvent = await prisma.webhookEvent.findUnique({
    where: { eventId: parsed.id },
  });

  if (existingEvent) {
    return {
      httpStatus: 200,
      status: "DUPLICATE" as const,
      eventId: parsed.id,
      message:
        "Evento ya procesado anteriormente (deduplicado sin efectos secundarios).",
    };
  }

  const targetStatus = WEBHOOK_EVENT_TO_STATUS[parsed.type];
  if (!targetStatus) {
    return {
      httpStatus: 400,
      status: "ERROR" as const,
      message: `Tipo de evento no soportado: ${parsed.type}`,
    };
  }

  const order = await prisma.order.findUnique({
    where: { buyOrder },
    include: {
      items: true,
      transactions: { orderBy: { createdAt: "desc" }, take: 1 },
    },
  });

  if (!order) {
    await prisma.webhookEvent.create({
      data: {
        eventId: parsed.id,
        provider,
        eventType: parsed.type,
        buyOrder,
        signatureValid: true,
        status: "ERROR",
        payloadJson: params.rawBody,
        errorMessage: `Orden ${buyOrder} no encontrada`,
      },
    });
    return {
      httpStatus: 404,
      status: "ERROR" as const,
      message: `Orden ${buyOrder} no encontrada`,
    };
  }

  const currentStatus = order.status as OrderStatus;
  if (!canTransition(currentStatus, targetStatus)) {
    await prisma.webhookEvent.create({
      data: {
        eventId: parsed.id,
        provider,
        eventType: parsed.type,
        orderId: order.id,
        buyOrder,
        signatureValid: true,
        status: "IGNORED_STATE",
        payloadJson: params.rawBody,
        errorMessage: `Transición ignorada: ${currentStatus} -> ${targetStatus}`,
        processedAt: new Date(),
      },
    });

    return {
      httpStatus: 200,
      status: "IGNORED_STATE" as const,
      eventId: parsed.id,
      message: `Webhook recibido pero ignorado porque la orden ya está en ${currentStatus} (no admite -> ${targetStatus}).`,
    };
  }

  const updatedOrder = await prisma.$transaction(async (tx) => {
    const latestTx = order.transactions[0];
    if (latestTx) {
      await tx.paymentTransaction.update({
        where: { id: latestTx.id },
        data: {
          status:
            targetStatus === "AUTHORIZED"
              ? "AUTHORIZED"
              : targetStatus === "REFUNDED"
                ? "REFUNDED"
                : targetStatus === "ABORTED"
                  ? "ABORTED"
                  : "REJECTED",
          authorizationCode:
            parsed.authorizationCode ??
            (targetStatus === "AUTHORIZED"
              ? String(Math.floor(100000 + Math.random() * 899999))
              : latestTx.authorizationCode),
          responseCode: targetStatus === "AUTHORIZED" ? 0 : -1,
          cardLast4: parsed.cardLast4 ?? latestTx.cardLast4 ?? "4242",
          paymentTypeCode:
            parsed.paymentTypeCode ?? latestTx.paymentTypeCode ?? "VN",
          committedAt: new Date(),
        },
      });
    }

    if (targetStatus === "AUTHORIZED") {
      for (const item of order.items) {
        await tx.product.updateMany({
          where: { id: item.productId, stock: { gte: item.quantity } },
          data: { stock: { decrement: item.quantity } },
        });
      }
    }

    const transitioned = await transitionOrder(tx, {
      orderId: order.id,
      toStatus: targetStatus,
      actor: "WEBHOOK",
      reason: `Webhook firmado ${parsed.type} (${parsed.id})`,
      metadata: {
        eventId: parsed.id,
        provider,
        authorizationCode: parsed.authorizationCode,
      },
      extraOrderData:
        targetStatus === "REFUNDED" ? { refundedClp: order.totalClp } : {},
    });

    await tx.webhookEvent.create({
      data: {
        eventId: parsed.id!,
        provider,
        eventType: parsed.type!,
        orderId: order.id,
        buyOrder,
        signatureValid: true,
        status: "PROCESSED",
        payloadJson: params.rawBody,
        processedAt: new Date(),
      },
    });

    return transitioned;
  });

  return {
    httpStatus: 200,
    status: "PROCESSED" as const,
    eventId: parsed.id,
    order: updatedOrder,
  };
}

/**
 * Ejecuta reembolso total o parcial de una orden autorizada.
 */
export async function refundOrder(params: {
  orderId: string;
  amountClp: number;
  reason?: string;
}) {
  const order = await prisma.order.findUnique({
    where: { id: params.orderId },
    include: {
      transactions: { orderBy: { createdAt: "desc" } },
    },
  });

  if (!order) {
    throw new Error("Orden no encontrada.");
  }

  if (
    order.status !== "AUTHORIZED" &&
    order.status !== "PARTIALLY_REFUNDED"
  ) {
    throw new Error(
      `Solo se pueden reembolsar órdenes AUTHORIZED o PARTIALLY_REFUNDED (estado actual: ${order.status}).`
    );
  }

  const remainingClp = order.totalClp - order.refundedClp;
  if (
    !Number.isInteger(params.amountClp) ||
    params.amountClp <= 0 ||
    params.amountClp > remainingClp
  ) {
    throw new Error(
      `Monto de reembolso inválido. Disponible para reembolsar: $${remainingClp.toLocaleString("es-CL")} CLP.`
    );
  }

  const authorizedTx = order.transactions.find(
    (t) => t.status === "AUTHORIZED" || t.status === "REFUNDED"
  );

  let providerRefundResponse: Record<string, unknown> = {
    type: params.amountClp === remainingClp ? "NULLIFIED" : "PARTIAL_NULLIFIED",
    mode: "SIMULATED",
  };

  if (
    authorizedTx?.mode === "SANDBOX" &&
    authorizedTx.provider === "WEBPAY_PLUS" &&
    authorizedTx.externalToken &&
    !authorizedTx.externalToken.startsWith("01ab_seed_")
  ) {
    const tbkRefund = await refundWebpayTransaction(
      authorizedTx.externalToken,
      params.amountClp
    );
    providerRefundResponse = { ...tbkRefund, mode: "SANDBOX" };
  }

  const newRefundedClp = order.refundedClp + params.amountClp;
  const targetStatus: OrderStatus =
    newRefundedClp >= order.totalClp ? "REFUNDED" : "PARTIALLY_REFUNDED";

  const updatedOrder = await prisma.$transaction(async (tx) => {
    if (authorizedTx && targetStatus === "REFUNDED") {
      await tx.paymentTransaction.update({
        where: { id: authorizedTx.id },
        data: { status: "REFUNDED" },
      });
    }

    return transitionOrder(tx, {
      orderId: order.id,
      toStatus: targetStatus,
      actor: "ADMIN",
      reason:
        params.reason?.trim() ||
        `Reembolso de $${params.amountClp.toLocaleString("es-CL")} CLP (${targetStatus === "REFUNDED" ? "total" : "parcial"})`,
      metadata: {
        amountClp: params.amountClp,
        newRefundedClp,
        providerRefund: providerRefundResponse,
      },
      extraOrderData: {
        refundedClp: newRefundedClp,
      },
    });
  });

  return {
    order: updatedOrder,
    refund: {
      amountClp: params.amountClp,
      totalRefundedClp: newRefundedClp,
      remainingClp: order.totalClp - newRefundedClp,
      providerResponse: providerRefundResponse,
    },
  };
}

export async function getOrderDetail(orderId: string) {
  return prisma.order.findUnique({
    where: { id: orderId },
    include: {
      items: true,
      transactions: { orderBy: { createdAt: "desc" } },
      events: { orderBy: { createdAt: "asc" } },
    },
  });
}
