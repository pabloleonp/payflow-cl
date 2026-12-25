import crypto from "node:crypto";
import { prisma } from "./prisma";

const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000; // 24 horas

/**
 * Serializa de forma determinística cualquier objeto JSON para calcular
 * el hash del payload y detectar reutilización de una Idempotency-Key con datos distintos.
 */
function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalStringify).join(",")}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>).sort(
    ([a], [b]) => a.localeCompare(b)
  );
  return `{${entries
    .map(([k, v]) => `${JSON.stringify(k)}:${canonicalStringify(v)}`)
    .join(",")}}`;
}

export function hashRequestPayload(payload: unknown): string {
  return crypto
    .createHash("sha256")
    .update(canonicalStringify(payload))
    .digest("hex");
}

export interface IdempotentResult<T = unknown> {
  statusCode: number;
  body: T;
  replayed: boolean;
  idempotencyKey?: string;
}

export interface ExecuteIdempotentParams<T> {
  key: string | null | undefined;
  method: string;
  path: string;
  payload: unknown;
  handler: () => Promise<{ statusCode: number; body: T }>;
}

/**
 * Garantiza ejecución exactamente-una-vez para endpoints mutantes (crear orden, reembolsos).
 * - Misma key + mismo payload => devuelve la respuesta original con `replayed: true`.
 * - Misma key + distinto payload => 409 Conflict (`IDEMPOTENCY_KEY_MISMATCH`).
 * - Misma key en curso => 409 Conflict (`IDEMPOTENCY_IN_PROGRESS`).
 */
export async function executeIdempotent<T>(
  params: ExecuteIdempotentParams<T>
): Promise<IdempotentResult<T | { error: string; code: string }>> {
  const key = params.key?.trim();
  if (!key) {
    const result = await params.handler();
    return { ...result, replayed: false };
  }

  const requestHash = hashRequestPayload(params.payload);
  const now = new Date();

  const existing = await prisma.idempotencyRecord.findUnique({
    where: { key },
  });

  if (existing && existing.expiresAt > now) {
    if (existing.requestHash !== requestHash) {
      return {
        statusCode: 409,
        replayed: false,
        idempotencyKey: key,
        body: {
          error:
            "La Idempotency-Key ya fue usada con un payload diferente. Genera una nueva clave para una operación distinta.",
          code: "IDEMPOTENCY_KEY_MISMATCH",
        },
      };
    }

    if (existing.status === "IN_PROGRESS") {
      return {
        statusCode: 409,
        replayed: false,
        idempotencyKey: key,
        body: {
          error:
            "Ya existe una solicitud en curso con esta Idempotency-Key. Reintenta en unos segundos.",
          code: "IDEMPOTENCY_IN_PROGRESS",
        },
      };
    }

    if (existing.status === "COMPLETED" && existing.responseJson) {
      return {
        statusCode: existing.statusCode ?? 200,
        body: JSON.parse(existing.responseJson) as T,
        replayed: true,
        idempotencyKey: key,
      };
    }
  }

  // Si expiró, eliminamos el registro vencido antes de crear el nuevo lock
  if (existing && existing.expiresAt <= now) {
    await prisma.idempotencyRecord.delete({ where: { key } }).catch(() => {});
  }

  try {
    await prisma.idempotencyRecord.create({
      data: {
        key,
        method: params.method,
        path: params.path,
        requestHash,
        status: "IN_PROGRESS",
        expiresAt: new Date(Date.now() + IDEMPOTENCY_TTL_MS),
      },
    });
  } catch (err: unknown) {
    // Condición de carrera: otra solicitud insertó la misma key milisegundos antes
    const prismaErr = err as { code?: string };
    if (prismaErr?.code === "P2002") {
      return {
        statusCode: 409,
        replayed: false,
        idempotencyKey: key,
        body: {
          error: "Solicitud concurrente detectada con la misma Idempotency-Key.",
          code: "IDEMPOTENCY_IN_PROGRESS",
        },
      };
    }
    throw err;
  }

  try {
    const result = await params.handler();

    await prisma.idempotencyRecord.update({
      where: { key },
      data: {
        status: "COMPLETED",
        statusCode: result.statusCode,
        responseJson: JSON.stringify(result.body),
      },
    });

    return {
      ...result,
      replayed: false,
      idempotencyKey: key,
    };
  } catch (error) {
    // Liberar el lock si ocurrió un error inesperado antes de responder
    await prisma.idempotencyRecord.delete({ where: { key } }).catch(() => {});
    throw error;
  }
}
