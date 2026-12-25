import { describe, it, expect } from "vitest";
import {
  assertValidTransition,
  canTransition,
  InvalidStateTransitionError,
  TERMINAL_STATUSES,
} from "@/lib/state-machine";

describe("Order State Machine", () => {
  it("allows valid lifecycle transitions", () => {
    expect(canTransition("CREATED", "PENDING_PAYMENT")).toBe(true);
    expect(canTransition("PENDING_PAYMENT", "AUTHORIZED")).toBe(true);
    expect(canTransition("PENDING_PAYMENT", "FAILED")).toBe(true);
    expect(canTransition("PENDING_PAYMENT", "ABORTED")).toBe(true);
    expect(canTransition("PENDING_PAYMENT", "EXPIRED")).toBe(true);
    expect(canTransition("AUTHORIZED", "PARTIALLY_REFUNDED")).toBe(true);
    expect(canTransition("AUTHORIZED", "REFUNDED")).toBe(true);
    expect(canTransition("PARTIALLY_REFUNDED", "PARTIALLY_REFUNDED")).toBe(
      true
    );
    expect(canTransition("PARTIALLY_REFUNDED", "REFUNDED")).toBe(true);
  });

  it("blocks invalid and out-of-order transitions", () => {
    expect(canTransition("CREATED", "AUTHORIZED")).toBe(false);
    expect(canTransition("AUTHORIZED", "PENDING_PAYMENT")).toBe(false);
    expect(canTransition("AUTHORIZED", "FAILED")).toBe(false);
    expect(canTransition("REFUNDED", "AUTHORIZED")).toBe(false);
    expect(canTransition("FAILED", "AUTHORIZED")).toBe(false);
    expect(canTransition("ABORTED", "AUTHORIZED")).toBe(false);
  });

  it("throws InvalidStateTransitionError when asserting illegal transition", () => {
    expect(() => assertValidTransition("REFUNDED", "AUTHORIZED")).toThrow(
      InvalidStateTransitionError
    );
  });

  it("treats FAILED, ABORTED, EXPIRED, and REFUNDED as terminal", () => {
    for (const status of TERMINAL_STATUSES) {
      expect(canTransition(status, "AUTHORIZED")).toBe(false);
      expect(canTransition(status, "PENDING_PAYMENT")).toBe(false);
    }
  });
});
