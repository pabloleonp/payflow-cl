import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const records = await prisma.idempotencyRecord.findMany({
      orderBy: { createdAt: "desc" },
      take: 30,
      select: {
        id: true,
        key: true,
        method: true,
        path: true,
        requestHash: true,
        status: true,
        statusCode: true,
        createdAt: true,
        expiresAt: true,
      },
    });
    return NextResponse.json({ records });
  } catch (error) {
    console.error("GET /api/idempotency error:", error);
    return NextResponse.json(
      { error: "No se pudieron obtener las llaves de idempotencia." },
      { status: 500 }
    );
  }
}
