import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { signWebhookPayload } from "@/lib/webhook-security";
import { processSignedWebhook } from "@/lib/orders";

const simulateSchema = z.object({
  buyOrder: z.string().min(3),
  type: z.enum([
    "payment.authorized",
    "payment.rejected",
    "payment.aborted",
    "payment.refunded",
  ]),
  eventId: z.string().optional(),
  tamperSignature: z.boolean().optional().default(false),
  provider: z.enum(["WEBPAY_PLUS", "MERCADOPAGO_SIM"]).default("MERCADOPAGO_SIM"),
});

/**
 * Endpoint de demostración para la Consola de Operaciones:
 * Firma un payload con HMAC-SHA256 (o manipula la firma si `tamperSignature=true`)
 * y lo despacha por el mismo pipeline real de `processSignedWebhook`.
 */
export async function POST(request: NextRequest) {
  try {
    const json = await request.json();
    const parsed = simulateSchema.safeParse(json);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Parámetros de simulación inválidos." },
        { status: 400 }
      );
    }

    const eventId =
      parsed.data.eventId?.trim() ||
      `evt_sim_${crypto.randomBytes(6).toString("hex")}`;

    const payload = {
      id: eventId,
      type: parsed.data.type,
      provider: parsed.data.provider,
      buyOrder: parsed.data.buyOrder,
      authorizationCode: String(Math.floor(100000 + Math.random() * 899999)),
      cardLast4: "6623",
      paymentTypeCode: "VN",
      sentAt: new Date().toISOString(),
    };

    const rawBody = JSON.stringify(payload);
    const validSignature = signWebhookPayload(rawBody);
    const signatureHeader = parsed.data.tamperSignature
      ? validSignature.replace(/v1=[0-9a-f]+/, "v1=deadbeef00000000tampered")
      : validSignature;

    const result = await processSignedWebhook({
      rawBody,
      signatureHeader,
    });

    return NextResponse.json(
      {
        dispatchedEventId: eventId,
        signatureHeader,
        tampered: parsed.data.tamperSignature,
        result,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("POST /api/webhooks/simulate error:", error);
    return NextResponse.json(
      { error: "Error al simular webhook." },
      { status: 500 }
    );
  }
}
