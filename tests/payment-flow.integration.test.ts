import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { prisma } from "@/lib/prisma";
import { executeIdempotent } from "@/lib/idempotency";
import {
  createOrderAndInitiatePayment,
  handleWebpayReturn,
  processSignedWebhook,
  refundOrder,
} from "@/lib/orders";
import { signWebhookPayload } from "@/lib/webhook-security";

describe("Payment Engine Integration (Idempotency, Webpay Return, Webhooks, Refunds)", () => {
  let testProductId: string;
  const createdOrderIds: string[] = [];
  const createdIdemKeys: string[] = [];
  const createdWebhookIds: string[] = [];

  beforeAll(async () => {
    const product = await prisma.product.upsert({
      where: { sku: "TEST-SKU-999" },
      update: { stock: 50, active: true },
      create: {
        sku: "TEST-SKU-999",
        name: "Producto Test Integración",
        description: "Solo para pruebas automatizadas",
        category: "Test",
        priceClp: 100000,
        stock: 50,
        active: true,
      },
    });
    testProductId = product.id;
  });

  afterAll(async () => {
    if (createdWebhookIds.length) {
      await prisma.webhookEvent.deleteMany({
        where: { eventId: { in: createdWebhookIds } },
      });
    }
    if (createdIdemKeys.length) {
      await prisma.idempotencyRecord.deleteMany({
        where: { key: { in: createdIdemKeys } },
      });
    }
    if (createdOrderIds.length) {
      await prisma.order.deleteMany({
        where: { id: { in: createdOrderIds } },
      });
    }
    await prisma.product.deleteMany({ where: { sku: "TEST-SKU-999" } });
    await prisma.$disconnect();
  });

  it("enforces Idempotency-Key replay and rejects mismatched payloads with 409", async () => {
    const key = `test_idem_${Date.now()}`;
    createdIdemKeys.push(key);

    const payload = {
      customerName: "Test User",
      customerEmail: "test@empresa.cl",
      provider: "WEBPAY_PLUS" as const,
      forceSimulated: true,
      items: [{ productId: testProductId, quantity: 1 }],
    };

    const first = await executeIdempotent({
      key,
      method: "POST",
      path: "/api/orders",
      payload,
      handler: async () => ({
        statusCode: 201,
        body: await createOrderAndInitiatePayment(
          payload,
          "http://localhost:3001"
        ),
      }),
    });

    expect(first.statusCode).toBe(201);
    expect(first.replayed).toBe(false);
    const firstOrderId = (first.body as { order: { id: string } }).order.id;
    createdOrderIds.push(firstOrderId);

    // Segundo envío idéntico => replay sin duplicar orden
    const second = await executeIdempotent({
      key,
      method: "POST",
      path: "/api/orders",
      payload,
      handler: async () => {
        throw new Error("Handler should NOT be called on idempotent replay");
      },
    });

    expect(second.statusCode).toBe(201);
    expect(second.replayed).toBe(true);
    expect((second.body as { order: { id: string } }).order.id).toBe(
      firstOrderId
    );

    // Tercer envío con misma key pero payload distinto => 409 Conflict
    const mismatch = await executeIdempotent({
      key,
      method: "POST",
      path: "/api/orders",
      payload: { ...payload, items: [{ productId: testProductId, quantity: 2 }] },
      handler: async () => {
        throw new Error("Should not run");
      },
    });

    expect(mismatch.statusCode).toBe(409);
    expect((mismatch.body as { code: string }).code).toBe(
      "IDEMPOTENCY_KEY_MISMATCH"
    );
  });

  it("completes Webpay return, guards double callback, and supports partial + full refunds", async () => {
    const created = await createOrderAndInitiatePayment(
      {
        customerName: "Cliente Refund",
        customerEmail: "refund@empresa.cl",
        provider: "WEBPAY_PLUS",
        forceSimulated: true,
        items: [{ productId: testProductId, quantity: 1 }],
      },
      "http://localhost:3001"
    );
    createdOrderIds.push(created.order.id);

    // 1. Retorno Webpay exitoso
    const ret1 = await handleWebpayReturn({
      tokenWs: created.payment.token,
      simulatedOutcome: "AUTHORIZED",
    });
    expect(ret1.outcome).toBe("AUTHORIZED");
    expect(ret1.order?.status).toBe("AUTHORIZED");

    // 2. Doble callback (recarga de navegador) => idempotente
    const ret2 = await handleWebpayReturn({
      tokenWs: created.payment.token,
      simulatedOutcome: "AUTHORIZED",
    });
    expect(ret2.outcome).toBe("ALREADY_PROCESSED");
    expect(ret2.order?.status).toBe("AUTHORIZED");

    // 3. Reembolso parcial ($40.000 de $100.000)
    const partial = await refundOrder({
      orderId: created.order.id,
      amountClp: 40000,
      reason: "Devolución parcial",
    });
    expect(partial.order.status).toBe("PARTIALLY_REFUNDED");
    expect(partial.order.refundedClp).toBe(40000);

    // 4. Reembolso restante ($60.000) => REFUNDED
    const full = await refundOrder({
      orderId: created.order.id,
      amountClp: 60000,
      reason: "Saldo restante",
    });
    expect(full.order.status).toBe("REFUNDED");
    expect(full.order.refundedClp).toBe(100000);
  });

  it("handles Webpay user abort (TBK_TOKEN) and timeout (TBK_ORDEN_COMPRA)", async () => {
    const abortedOrder = await createOrderAndInitiatePayment(
      {
        customerName: "Cliente Abort",
        customerEmail: "abort@empresa.cl",
        provider: "WEBPAY_PLUS",
        forceSimulated: true,
        items: [{ productId: testProductId, quantity: 1 }],
      },
      "http://localhost:3001"
    );
    createdOrderIds.push(abortedOrder.order.id);

    const abortRes = await handleWebpayReturn({
      tbkToken: abortedOrder.payment.token,
      tbkOrdenCompra: abortedOrder.order.buyOrder,
    });
    expect(abortRes.outcome).toBe("ABORTED");
    expect(abortRes.order?.status).toBe("ABORTED");

    const timeoutOrder = await createOrderAndInitiatePayment(
      {
        customerName: "Cliente Timeout",
        customerEmail: "timeout@empresa.cl",
        provider: "WEBPAY_PLUS",
        forceSimulated: true,
        items: [{ productId: testProductId, quantity: 1 }],
      },
      "http://localhost:3001"
    );
    createdOrderIds.push(timeoutOrder.order.id);

    const timeoutRes = await handleWebpayReturn({
      tbkOrdenCompra: timeoutOrder.order.buyOrder,
    });
    expect(timeoutRes.outcome).toBe("EXPIRED");
    expect(timeoutRes.order?.status).toBe("EXPIRED");
  });

  it("verifies signed webhooks, deduplicates eventId, and ignores out-of-order states", async () => {
    const created = await createOrderAndInitiatePayment(
      {
        customerName: "Cliente Webhook",
        customerEmail: "webhook@empresa.cl",
        provider: "MERCADOPAGO_SIM",
        forceSimulated: true,
        items: [{ productId: testProductId, quantity: 1 }],
      },
      "http://localhost:3001"
    );
    createdOrderIds.push(created.order.id);

    const eventId1 = `evt_int_auth_${Date.now()}`;
    createdWebhookIds.push(eventId1);
    const body1 = JSON.stringify({
      id: eventId1,
      type: "payment.authorized",
      provider: "MERCADOPAGO_SIM",
      buyOrder: created.order.buyOrder,
    });

    // 1. Firma inválida => 401
    const badSig = await processSignedWebhook({
      rawBody: body1,
      signatureHeader: "t=1700000000,v1=invalid",
    });
    expect(badSig.httpStatus).toBe(401);
    expect(badSig.status).toBe("REJECTED_SIGNATURE");

    // 2. Firma válida => PROCESSED
    const sig1 = signWebhookPayload(body1);
    const okRes = await processSignedWebhook({
      rawBody: body1,
      signatureHeader: sig1,
    });
    expect(okRes.httpStatus).toBe(200);
    expect(okRes.status).toBe("PROCESSED");

    // 3. Mismo eventId repetido => DUPLICATE (sin re-procesar)
    const dupRes = await processSignedWebhook({
      rawBody: body1,
      signatureHeader: sig1,
    });
    expect(dupRes.httpStatus).toBe(200);
    expect(dupRes.status).toBe("DUPLICATE");

    // 4. Evento fuera de orden (intentar rechazar orden ya AUTHORIZED) => IGNORED_STATE
    const eventId2 = `evt_int_ooo_${Date.now()}`;
    createdWebhookIds.push(eventId2);
    const body2 = JSON.stringify({
      id: eventId2,
      type: "payment.rejected",
      provider: "MERCADOPAGO_SIM",
      buyOrder: created.order.buyOrder,
    });
    const oooRes = await processSignedWebhook({
      rawBody: body2,
      signatureHeader: signWebhookPayload(body2),
    });
    expect(oooRes.httpStatus).toBe(200);
    expect(oooRes.status).toBe("IGNORED_STATE");
  });
});
