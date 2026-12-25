import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({
      status: "ok",
      service: "payflow-cl",
      webpayEnv: process.env.TBK_ENV || "integration",
      timestamp: new Date().toISOString(),
    });
  } catch {
    return NextResponse.json(
      { status: "error", service: "payflow-cl" },
      { status: 503 }
    );
  }
}
