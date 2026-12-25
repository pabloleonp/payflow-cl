import crypto from "node:crypto";

const DEFAULT_WEBHOOK_SECRET = "whsec_payflow_cl_dev_secret_2026";
const DEFAULT_TOLERANCE_SECONDS = 300; // 5 minutos contra ataques de replay

export function getWebhookSecret(): string {
  return process.env.WEBHOOK_SECRET || DEFAULT_WEBHOOK_SECRET;
}

/**
 * Firma un payload de webhook con HMAC-SHA256 usando el patrón `t=<unix>,v1=<hex>`
 * (mismo estándar que Stripe / Mercado Pago para prevenir tampering y replay attacks).
 */
export function signWebhookPayload(
  rawBody: string,
  timestampSeconds = Math.floor(Date.now() / 1000),
  secret = getWebhookSecret()
): string {
  const signedPayload = `${timestampSeconds}.${rawBody}`;
  const hmac = crypto
    .createHmac("sha256", secret)
    .update(signedPayload, "utf8")
    .digest("hex");

  return `t=${timestampSeconds},v1=${hmac}`;
}

export interface WebhookVerificationResult {
  valid: boolean;
  reason?: string;
}

/**
 * Verifica la firma HMAC-SHA256 en tiempo constante (`timingSafeEqual`) y
 * valida que el timestamp esté dentro de la ventana de tolerancia.
 */
export function verifyWebhookSignature(
  rawBody: string,
  signatureHeader: string | null | undefined,
  secret = getWebhookSecret(),
  toleranceSeconds = DEFAULT_TOLERANCE_SECONDS,
  nowSeconds = Math.floor(Date.now() / 1000)
): WebhookVerificationResult {
  if (!signatureHeader) {
    return { valid: false, reason: "Header x-payflow-signature ausente" };
  }

  const parts = Object.fromEntries(
    signatureHeader
      .split(",")
      .map((segment) => segment.trim().split("="))
      .filter(([k, v]) => Boolean(k && v))
  );

  const timestamp = Number(parts.t);
  const receivedSig = parts.v1;

  if (!Number.isFinite(timestamp) || !receivedSig) {
    return {
      valid: false,
      reason: "Formato de firma inválido (esperado: t=<unix>,v1=<hex>)",
    };
  }

  if (Math.abs(nowSeconds - timestamp) > toleranceSeconds) {
    return {
      valid: false,
      reason: `Timestamp fuera de la ventana de tolerancia (${toleranceSeconds}s)`,
    };
  }

  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.${rawBody}`, "utf8")
    .digest("hex");

  const expectedBuf = Buffer.from(expectedSig, "utf8");
  const receivedBuf = Buffer.from(receivedSig, "utf8");

  if (
    expectedBuf.length !== receivedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, receivedBuf)
  ) {
    return { valid: false, reason: "Firma HMAC-SHA256 no coincide" };
  }

  return { valid: true };
}
