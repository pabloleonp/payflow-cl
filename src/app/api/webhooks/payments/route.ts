import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { processSignedWebhook } from "@/lib/orders";

export async function GET() {
  try {
    const events = await prisma.webhookEvent.findMany({
      orderBy: { receivedAt: "desc" },
      take: 40,
    });
    return NextResponse.json({ events });
  } catch (error) {
    console.error("GET /api/webhooks/payments error:", error);
    return NextResponse.json(
      { error: "No se pudieron cargar los webhooks." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.text();
    const signatureHeader = request.headers.get("x-payflow-signature");

    const result = await processSignedWebhook({
      rawBody,
      signatureHeader,
    });

    return NextResponse.json(result, { status: result.httpStatus });
  } catch (error) {
    console.error("POST /api/webhooks/payments error:", error);
    return NextResponse.json(
      { error: "Error interno procesando webhook." },
      { status: 500 }
    );
  }
}
