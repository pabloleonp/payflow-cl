import { NextRequest, NextResponse } from "next/server";
import { getOrderDetail } from "@/lib/orders";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const order = await getOrderDetail(id);

    if (!order) {
      return NextResponse.json(
        { error: "Orden no encontrada." },
        { status: 404 }
      );
    }

    return NextResponse.json({ order });
  } catch (error) {
    console.error("GET /api/orders/[id] error:", error);
    return NextResponse.json(
      { error: "Error al consultar el detalle de la orden." },
      { status: 500 }
    );
  }
}
