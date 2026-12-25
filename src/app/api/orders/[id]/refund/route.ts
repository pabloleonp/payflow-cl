import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { executeIdempotent } from "@/lib/idempotency";
import { refundOrder } from "@/lib/orders";

const refundSchema = z.object({
  amountClp: z.number().int().positive("El monto debe ser un entero positivo"),
  reason: z.string().max(240).optional(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const rawJson = await request.json();
    const parsed = refundSchema.safeParse(rawJson);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Datos de reembolso inválidos.",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const idempotencyKey = request.headers.get("idempotency-key");

    const result = await executeIdempotent<Record<string, unknown>>({
      key: idempotencyKey,
      method: "POST",
      path: `/api/orders/${id}/refund`,
      payload: { orderId: id, ...parsed.data },
      handler: async () => {
        try {
          const data = await refundOrder({
            orderId: id,
            amountClp: parsed.data.amountClp,
            reason: parsed.data.reason,
          });
          return { statusCode: 200, body: data };
        } catch (err) {
          return {
            statusCode: 400,
            body: {
              error:
                err instanceof Error
                  ? err.message
                  : "No se pudo ejecutar el reembolso.",
            },
          };
        }
      },
    });

    const headers: Record<string, string> = {};
    if (result.idempotencyKey) {
      headers["Idempotency-Key"] = result.idempotencyKey;
      headers["Idempotency-Replayed"] = String(result.replayed);
    }

    return NextResponse.json(
      {
        ...result.body,
        idempotencyReplayed: result.replayed,
      },
      { status: result.statusCode, headers }
    );
  } catch (error) {
    console.error("POST /api/orders/[id]/refund error:", error);
    return NextResponse.json(
      { error: "Error interno al procesar el reembolso." },
      { status: 500 }
    );
  }
}
