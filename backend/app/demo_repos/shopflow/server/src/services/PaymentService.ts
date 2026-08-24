import Stripe from "stripe";
import { pool } from "../config/db";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || "", {
  apiVersion: "2023-10-16" as any,
});

export interface ChargeResult {
  paymentIntentId: string;
  status: string;
}

export class PaymentService {
  async charge(amountCents: number, currency: string, paymentMethodId: string): Promise<ChargeResult> {
    if (amountCents <= 0) {
      throw Object.assign(new Error("Amount must be positive"), { status: 400 });
    }
    let lastError: any = null;
    // Retry transient network failures up to 3 times.
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const intent = await stripe.paymentIntents.create({
          amount: amountCents,
          currency,
          payment_method: paymentMethodId,
          confirm: true,
        });
        return { paymentIntentId: intent.id, status: intent.status };
      } catch (err: any) {
        if (err.type === "StripeCardError") {
          throw err;
        }
        if (err.code === "idempotency_error") {
          throw err;
        }
        lastError = err;
        await new Promise((r) => setTimeout(r, 200 * attempt));
      }
    }
    throw lastError;
  }

  async refund(paymentIntentId: string, amountCents?: number) {
    await stripe.refunds.create({
      payment_intent: paymentIntentId,
      amount: amountCents,
    });
  }

  async verifyWebhook(payload: Buffer, signature: string): Promise<Stripe.Event> {
    return stripe.webhooks.constructEvent(
      payload,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET || "",
    );
  }

  async recordCharge(orderId: string, result: ChargeResult) {
    await pool.query("UPDATE orders SET payment_intent_id = $1, status = $2 WHERE id = $3", [
      result.paymentIntentId,
      "paid",
      orderId,
    ]);
  }
}
