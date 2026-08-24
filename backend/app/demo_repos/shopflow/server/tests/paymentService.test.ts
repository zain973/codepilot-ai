import { describe, it, expect, vi, beforeEach } from "vitest";
import { PaymentService } from "../src/services/PaymentService";

const createIntent = vi.fn();

vi.mock("stripe", () => ({
  default: class StripeMock {
    paymentIntents = { create: createIntent };
    refunds = { create: vi.fn() };
    webhooks = { constructEvent: vi.fn() };
  },
}));

describe("PaymentService", () => {
  let service: PaymentService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new PaymentService();
    (service as any).stripe = { paymentIntents: { create: createIntent } };
  });

  it("charges a positive amount", async () => {
    createIntent.mockResolvedValue({ id: "pi_123", status: "succeeded" });
    const result = await service.charge(1000, "usd", "pm_1");
    expect(result.status).toBe("succeeded");
  });

  it("rejects non-positive amounts", async () => {
    await expect(service.charge(0, "usd", "pm_1")).rejects.toMatchObject({ status: 400 });
  });

  it("does not retry card declines", async () => {
    const cardError = Object.assign(new Error("declined"), { type: "StripeCardError" });
    createIntent.mockRejectedValue(cardError);
    await expect(service.charge(1000, "usd", "pm_1")).rejects.toBe(cardError);
    expect(createIntent).toHaveBeenCalledTimes(1);
  });

  it("retries transient network failures up to three attempts", async () => {
    const networkError = Object.assign(new Error("connection reset"), { code: "ECONNRESET" });
    createIntent
      .mockRejectedValueOnce(networkError)
      .mockRejectedValueOnce(networkError)
      .mockResolvedValueOnce({ id: "pi_456", status: "succeeded" });
    const result = await service.charge(1000, "usd", "pm_1");
    expect(result.paymentIntentId).toBe("pi_456");
    expect(createIntent).toHaveBeenCalledTimes(3);
  });
});
