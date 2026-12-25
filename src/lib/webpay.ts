/**
 * Cliente HTTP oficial para Transbank Webpay Plus REST API v1.2.
 * Usa por defecto las credenciales públicas de integración (Sandbox) de Transbank.
 * Documentación: https://www.transbankdevelopers.cl/referencia/webpay
 */

const DEFAULT_TBK_BASE_URL = "https://webpay3gint.transbank.cl";
const DEFAULT_TBK_API_KEY_ID = "597055555532";
const DEFAULT_TBK_API_KEY_SECRET =
  "579B532A7440BB0C9079DED94D31EA1615BACEB56610332264630D42D0A36B1C";

const WEBPAY_V12_PREFIX = "/rswebpaytransaction/api/webpay/v1.2/transactions";

export interface WebpayCreateRequest {
  buyOrder: string;
  sessionId: string;
  amount: number;
  returnUrl: string;
}

export interface WebpayCreateResponse {
  token: string;
  url: string;
}

export interface WebpayCommitResponse {
  vci?: string;
  amount: number;
  status: string; // "AUTHORIZED" | "FAILED" | ...
  buy_order: string;
  session_id: string;
  card_detail?: {
    card_number?: string;
  };
  accounting_date?: string;
  transaction_date?: string;
  authorization_code?: string;
  payment_type_code?: string;
  response_code: number; // 0 = Aprobada
  installments_number?: number;
  installments_amount?: number;
  balance?: number;
}

export interface WebpayRefundResponse {
  type: "REVERSED" | "NULLIFIED";
  authorization_code?: string;
  authorization_date?: string;
  nullified_amount?: number;
  balance?: number;
  response_code?: number;
}

export class WebpayApiError extends Error {
  readonly statusCode: number;
  readonly rawBody: string;

  constructor(message: string, statusCode: number, rawBody: string) {
    super(message);
    this.name = "WebpayApiError";
    this.statusCode = statusCode;
    this.rawBody = rawBody;
  }
}

function getConfig() {
  return {
    baseUrl: (process.env.TBK_BASE_URL || DEFAULT_TBK_BASE_URL).replace(
      /\/+$/,
      ""
    ),
    apiKeyId: process.env.TBK_API_KEY_ID || DEFAULT_TBK_API_KEY_ID,
    apiKeySecret: process.env.TBK_API_KEY_SECRET || DEFAULT_TBK_API_KEY_SECRET,
  };
}

async function webpayFetch<T>(
  path: string,
  options: { method: "GET" | "POST" | "PUT"; body?: unknown }
): Promise<T> {
  const { baseUrl, apiKeyId, apiKeySecret } = getConfig();
  const url = `${baseUrl}${path}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch(url, {
      method: options.method,
      headers: {
        "Content-Type": "application/json",
        "Tbk-Api-Key-Id": apiKeyId,
        "Tbk-Api-Key-Secret": apiKeySecret,
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
      cache: "no-store",
    });

    const rawText = await response.text();
    if (!response.ok) {
      throw new WebpayApiError(
        `Transbank Webpay API error (${response.status}): ${rawText}`,
        response.status,
        rawText
      );
    }

    return JSON.parse(rawText) as T;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Paso 1: Crear transacción en Webpay Plus.
 * Retorna `token` y `url` para redirigir al usuario vía formulario POST con `token_ws`.
 */
export async function createWebpayTransaction(
  req: WebpayCreateRequest
): Promise<WebpayCreateResponse> {
  if (req.buyOrder.length > 26) {
    throw new Error(
      `buy_order excede el límite de 26 caracteres de Transbank (${req.buyOrder.length})`
    );
  }
  if (!Number.isInteger(req.amount) || req.amount <= 0) {
    throw new Error("El monto en CLP debe ser un entero positivo");
  }

  return webpayFetch<WebpayCreateResponse>(WEBPAY_V12_PREFIX, {
    method: "POST",
    body: {
      buy_order: req.buyOrder,
      session_id: req.sessionId,
      amount: req.amount,
      return_url: req.returnUrl,
    },
  });
}

/**
 * Paso 2: Confirmar (commit) transacción tras el retorno del tarjetahabiente.
 */
export async function commitWebpayTransaction(
  token: string
): Promise<WebpayCommitResponse> {
  return webpayFetch<WebpayCommitResponse>(
    `${WEBPAY_V12_PREFIX}/${encodeURIComponent(token)}`,
    { method: "PUT" }
  );
}

/**
 * Consultar estado actual de una transacción en Webpay Plus.
 */
export async function getWebpayTransactionStatus(
  token: string
): Promise<WebpayCommitResponse> {
  return webpayFetch<WebpayCommitResponse>(
    `${WEBPAY_V12_PREFIX}/${encodeURIComponent(token)}`,
    { method: "GET" }
  );
}

/**
 * Reversar (mismo día) o anular total/parcialmente una transacción autorizada.
 */
export async function refundWebpayTransaction(
  token: string,
  amount: number
): Promise<WebpayRefundResponse> {
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new Error("El monto de reembolso debe ser un entero positivo en CLP");
  }
  return webpayFetch<WebpayRefundResponse>(
    `${WEBPAY_V12_PREFIX}/${encodeURIComponent(token)}/refunds`,
    {
      method: "POST",
      body: { amount },
    }
  );
}
