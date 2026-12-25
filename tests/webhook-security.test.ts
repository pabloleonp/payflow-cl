import { describe, it, expect } from "vitest";
import {
  signWebhookPayload,
  verifyWebhookSignature,
} from "@/lib/webhook-security";

describe("Webhook HMAC-SHA256 Security", () => {
  const secret = "whsec_test_secret_123";
  const payload = JSON.stringify({
    id: "evt_001",
    type: "payment.authorized",
    buyOrder: "PF261225-ABC123",
  });

  it("accepts a valid signature within replay tolerance", () => {
    const now = 1_750_000_000;
    const header = signWebhookPayload(payload, now, secret);
    const result = verifyWebhookSignature(payload, header, secret, 300, now + 10);
    expect(result.valid).toBe(true);
  });

  it("rejects tampered payload body", () => {
    const now = 1_750_000_000;
    const header = signWebhookPayload(payload, now, secret);
    const tampered = payload.replace("authorized", "refunded");
    const result = verifyWebhookSignature(tampered, header, secret, 300, now);
    expect(result.valid).toBe(false);
  });

  it("rejects tampered signature hex", () => {
    const now = 1_750_000_000;
    const header = `t=${now},v1=${"0".repeat(64)}`;
    const result = verifyWebhookSignature(payload, header, secret, 300, now);
    expect(result.valid).toBe(false);
  });

  it("rejects expired timestamps (anti-replay)", () => {
    const oldTs = 1_750_000_000;
    const header = signWebhookPayload(payload, oldTs, secret);
    const result = verifyWebhookSignature(
      payload,
      header,
      secret,
      300,
      oldTs + 600
    );
    expect(result.valid).toBe(false);
    expect(result.reason).toContain("tolerancia");
  });

  it("rejects missing header", () => {
    const result = verifyWebhookSignature(payload, null, secret);
    expect(result.valid).toBe(false);
  });
});
