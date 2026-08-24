import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useCartStore } from "../hooks/useCart";
import { api } from "../lib/api";

export function CheckoutPage() {
  const items = useCartStore((s) => s.items);
  const totalCents = useCartStore((s) => s.totalCents);
  const [paymentMethodId, setPaymentMethodId] = useState("pm_card_visa");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();

  const submit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      await api.post("/api/orders/checkout", { paymentMethodId });
      navigate("/orders");
    } catch (err: any) {
      setError(err.message || "Checkout failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (items.length === 0) {
    return <div>Your cart is empty.</div>;
  }

  return (
    <div className="checkout">
      <h2>Checkout</h2>
      <p>Total: ${(totalCents / 100).toFixed(2)}</p>
      <label>
        Payment method
        <input value={paymentMethodId} onChange={(e) => setPaymentMethodId(e.target.value)} />
      </label>
      {error && <div className="checkout__error" role="alert">{error}</div>}
      <button disabled={submitting} onClick={submit}>
        {submitting ? "Processing…" : "Pay now"}
      </button>
    </div>
  );
}
