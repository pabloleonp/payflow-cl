import { NextRequest, NextResponse } from "next/server";
import { handleWebpayReturn } from "@/lib/orders";

async function processReturn(request: NextRequest) {
  const url = request.nextUrl;
  let tokenWs = url.searchParams.get("token_ws");
  let tbkToken = url.searchParams.get("TBK_TOKEN");
  let tbkOrdenCompra = url.searchParams.get("TBK_ORDEN_COMPRA");
  let tbkIdSesion = url.searchParams.get("TBK_ID_SESION");
  let simulatedOutcome = url.searchParams.get("sim_outcome") as
    | "AUTHORIZED"
    | "REJECTED"
    | null;
  let simulatedCardLast4 = url.searchParams.get("sim_card");
  let simulatedPaymentType = url.searchParams.get("sim_type");

  // Transbank puede enviar parámetros vía POST form-urlencoded o GET query params
  if (request.method === "POST") {
    try {
      const formData = await request.formData();
      tokenWs = tokenWs ?? (formData.get("token_ws") as string | null);
      tbkToken = tbkToken ?? (formData.get("TBK_TOKEN") as string | null);
      tbkOrdenCompra =
        tbkOrdenCompra ?? (formData.get("TBK_ORDEN_COMPRA") as string | null);
      tbkIdSesion =
        tbkIdSesion ?? (formData.get("TBK_ID_SESION") as string | null);
      simulatedOutcome =
        simulatedOutcome ??
        ((formData.get("sim_outcome") as "AUTHORIZED" | "REJECTED" | null) ??
          null);
      simulatedCardLast4 =
        simulatedCardLast4 ?? (formData.get("sim_card") as string | null);
      simulatedPaymentType =
        simulatedPaymentType ?? (formData.get("sim_type") as string | null);
    } catch {
      // Ignorar si no viene form-data
    }
  }

  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL || `${url.protocol}//${url.host}`;

  try {
    const result = await handleWebpayReturn({
      tokenWs,
      tbkToken,
      tbkOrdenCompra,
      tbkIdSesion,
      simulatedOutcome,
      simulatedCardLast4,
      simulatedPaymentType,
    });

    if (result.order) {
      return NextResponse.redirect(
        `${baseUrl}/orders/${result.order.id}?outcome=${result.outcome}`,
        303
      );
    }

    return NextResponse.redirect(
      `${baseUrl}/ops?error=${encodeURIComponent(result.outcome)}`,
      303
    );
  } catch (error) {
    console.error("Webpay return error:", error);
    const msg =
      error instanceof Error ? error.message : "Error procesando retorno Webpay";
    return NextResponse.redirect(
      `${baseUrl}/ops?error=${encodeURIComponent(msg)}`,
      303
    );
  }
}

export async function GET(request: NextRequest) {
  return processReturn(request);
}

export async function POST(request: NextRequest) {
  return processReturn(request);
}
