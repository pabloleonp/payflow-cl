import type { Prisma } from "@prisma/client";

export type OrderStatus =
  | "CREATED"
  | "PENDING_PAYMENT"
  | "AUTHORIZED"
  | "FAILED"
  | "ABORTED"
  | "EXPIRED"
  | "PARTIALLY_REFUNDED"
  | "REFUNDED";

export type EventActor =
  | "CUSTOMER"
  | "WEBPAY_CALLBACK"
  | "WEBHOOK"
  | "ADMIN"
  | "SYSTEM";

/**
 * Máquina de estados estricta de órdenes de pago.
 * Evita transiciones ilegales (por ejemplo, autorizar una orden ya reembolsada
 * o volver a PENDING_PAYMENT una orden ya autorizada por un webhook fuera de orden).
 */
export const ALLOWED_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  CREATED: ["PENDING_PAYMENT", "EXPIRED"],
  PENDING_PAYMENT: ["AUTHORIZED", "FAILED", "ABORTED", "EXPIRED"],
  AUTHORIZED: ["PARTIALLY_REFUNDED", "REFUNDED"],
  PARTIALLY_REFUNDED: ["PARTIALLY_REFUNDED", "REFUNDED"],
  FAILED: [],
  ABORTED: [],
  EXPIRED: [],
  REFUNDED: [],
};

export const TERMINAL_STATUSES: ReadonlySet<OrderStatus> = new Set([
  "FAILED",
  "ABORTED",
  "EXPIRED",
  "REFUNDED",
]);

export class InvalidStateTransitionError extends Error {
  readonly fromStatus: string;
  readonly toStatus: string;

  constructor(fromStatus: string, toStatus: string) {
    super(
      `Transición de estado inválida: ${fromStatus} -> ${toStatus}`
    );
    this.name = "InvalidStateTransitionError";
    this.fromStatus = fromStatus;
    this.toStatus = toStatus;
  }
}

export class OptimisticLockError extends Error {
  constructor(orderId: string) {
    super(
      `Conflicto de concurrencia al actualizar la orden ${orderId}. Reintenta la operación.`
    );
    this.name = "OptimisticLockError";
  }
}

export function canTransition(
  fromStatus: OrderStatus,
  toStatus: OrderStatus
): boolean {
  return ALLOWED_TRANSITIONS[fromStatus]?.includes(toStatus) ?? false;
}

export function assertValidTransition(
  fromStatus: OrderStatus,
  toStatus: OrderStatus
): void {
  if (!canTransition(fromStatus, toStatus)) {
    throw new InvalidStateTransitionError(fromStatus, toStatus);
  }
}

export interface TransitionOrderParams {
  orderId: string;
  toStatus: OrderStatus;
  actor: EventActor;
  reason: string;
  metadata?: Record<string, unknown>;
  extraOrderData?: Prisma.OrderUpdateManyMutationInput;
}

/**
 * Ejecuta una transición de estado dentro de una transacción Prisma usando
 * control de concurrencia optimista (campo `version`) y registrando un `OrderEvent`.
 */
export async function transitionOrder(
  tx: Prisma.TransactionClient,
  params: TransitionOrderParams
) {
  const order = await tx.order.findUnique({
    where: { id: params.orderId },
  });

  if (!order) {
    throw new Error(`Orden no encontrada: ${params.orderId}`);
  }

  const fromStatus = order.status as OrderStatus;
  assertValidTransition(fromStatus, params.toStatus);

  const updated = await tx.order.updateMany({
    where: {
      id: order.id,
      version: order.version,
    },
    data: {
      ...params.extraOrderData,
      status: params.toStatus,
      version: { increment: 1 },
    },
  });

  if (updated.count === 0) {
    throw new OptimisticLockError(order.id);
  }

  await tx.orderEvent.create({
    data: {
      orderId: order.id,
      fromStatus,
      toStatus: params.toStatus,
      actor: params.actor,
      reason: params.reason,
      metadataJson: params.metadata ? JSON.stringify(params.metadata) : null,
    },
  });

  return tx.order.findUniqueOrThrow({
    where: { id: order.id },
    include: {
      items: true,
      transactions: { orderBy: { createdAt: "desc" } },
      events: { orderBy: { createdAt: "asc" } },
    },
  });
}
