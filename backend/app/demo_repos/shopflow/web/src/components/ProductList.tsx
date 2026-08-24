import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { useCartStore } from "../hooks/useCart";

export interface Product {
  id: string;
  name: string;
  description: string;
  price_cents: number;
  category: string;
}

export function ProductList() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const addItem = useCartStore((s) => s.addItem);

  useEffect(() => {
    api
      .get<Product[]>("/api/products")
      .then((res) => setProducts(res))
      .catch((err) => setError(String(err)))
      .finally(() => setLoading(false));
  }, []);

  const handleAdd = async (productId: string) => {
    try {
      await addItem(productId, 1);
    } catch {
      window.location.href = "/login";
    }
  };

  if (loading) return <div className="product-list__loading">Loading products…</div>;
  if (error) return <div className="product-list__error">Could not load products. Is the API running?</div>;

  return (
    <div className="product-list">
      <h1>ShopFlow</h1>
      <div className="product-grid">
        {products.map((p) => (
          <article key={p.id} className="product-card">
            <h3>{p.name}</h3>
            <p>{p.description}</p>
            <strong>${(p.price_cents / 100).toFixed(2)}</strong>
            <button onClick={() => handleAdd(p.id)}>Add to cart</button>
          </article>
        ))}
      </div>
    </div>
  );
}
