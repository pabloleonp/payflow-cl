import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { executeIdempotent } from "@/lib/idempotency";
import { createOrderAndInitiatePayment } from "@/lib/orders";

const createOrderSchema = z.object({
  customerName: z.string().min(2, "Nombre requerido").max(120),
  customerEmail: z.string().email("Email inválido"),
  customerRut: z.string().max(20).optional().or(z.literal("")),
  provider: z.enum(["WEBPAY_PLUS", "MERCADOPAGO_SIM"]).default("WEBPAY_PLUS"),
  forceSimulated: z.boolean().optional().default(false),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.number().int().positive().max(20),
      })
    )
    .min(1, "Agrega al menos un producto"),
});

export async function GET(request: NextRequest) {
  try {
    const status = request.nextUrl.searchParams.get("status");
    const orders = await prisma.order.findMany({
      where: status && status !== "ALL" ? { status } : undefined,
      include: {
        items: true,
        transactions: { orderBy: { createdAt: "desc" } },
        events: { orderBy: { createdAt: "asc" } },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    const stats = {
      totalOrders: orders.length,
      authorizedCount: orders.filter(
        (o) => o.status === "AUTHORIZED" || o.status === "PARTIALLY_REFUNDED"
      ).length,
      authorizedVolumeClp: orders
        .filter(
          (o) =>
            o.status === "AUTHORIZED" || o.status === "PARTIALLY_REFUNDED"
        )
        .reduce((acc, o) => acc + (o.totalClp - o.refundedClp), 0),
      pendingCount: orders.filter((o) => o.status === "PENDING_PAYMENT").length,
      refundedCount: orders.filter(
        (o) => o.status === "REFUNDED" || o.status === "PARTIALLY_REFUNDED"
      ).length,
    };

    return NextResponse.json({ orders, stats });
  } catch (error) {
    console.error("GET /api/orders error:", error);
    return NextResponse.json(
      { error: "No se pudieron obtener las órdenes." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const rawJson = await request.json();
    const parsed = createOrderSchema.safeParse(rawJson);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Datos de orden inválidos.",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const idempotencyKey = request.headers.get("idempotency-key");
    const appBaseUrl =
      process.env.NEXT_PUBLIC_APP_URL ||
      `${request.nextUrl.protocol}//${request.nextUrl.host}`;

    const result = await executeIdempotent<Record<string, unknown>>({
      key: idempotencyKey,
      method: "POST",
      path: "/api/orders",
      payload: parsed.data,
      handler: async () => {
        try {
          const data = await createOrderAndInitiatePayment(
            parsed.data,
            appBaseUrl
          );
          return { statusCode: 201, body: data };
        } catch (err) {
          return {
            statusCode: 400,
            body: {
              error:
                err instanceof Error
                  ? err.message
                  : "Error al crear la orden.",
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
    console.error("POST /api/orders error:", error);
    return NextResponse.json(
      { error: "Error interno al procesar la orden." },
      { status: 500 }
    );
  }
}
