import { useCartStore } from "../hooks/useCart";

export function CartDrawer() {
  const { items, open, setOpen, updateQuantity, removeItem, totalCents } = useCartStore();

  if (!open) return null;

  return (
    <aside className="cart-drawer">
      <header>
        <h3>Your cart</h3>
        <button onClick={() => setOpen(false)}>×</button>
      </header>
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            <span>{item.quantity} × item</span>
            <span>${((item.unit_price_cents * item.quantity) / 100).toFixed(2)}</span>
            <button onClick={() => updateQuantity(item.id, item.quantity - 1)}>-</button>
            <button onClick={() => removeItem(item.id)}>Remove</button>
          </li>
        ))}
      </ul>
      <footer>
        Total: ${(totalCents / 100).toFixed(2)}
        <a href="/checkout">Checkout</a>
      </footer>
    </aside>
  );
}
