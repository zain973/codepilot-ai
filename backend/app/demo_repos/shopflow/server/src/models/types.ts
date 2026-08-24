export interface User {
  id: string;
  email: string;
  name: string;
  role: "customer" | "admin";
  created_at: Date;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  description: string;
  price_cents: number;
  category: string;
  stock: number;
}

export interface CartItem {
  id: string;
  product_id: string;
  quantity: number;
  unit_price_cents: number;
}

export interface Cart {
  userId: string;
  items: CartItem[];
  subtotalCents: number;
  discountCents: number;
  totalCents: number;
}

export interface Order {
  id: string;
  userId: string;
  status: "pending" | "paid" | "shipped" | "delivered" | "cancelled" | "failed";
  items: OrderItem[];
  totalCents: number;
  paymentIntentId?: string;
  createdAt: Date;
}

export interface OrderItem {
  productId: string;
  name: string;
  quantity: number;
  unitPriceCents: number;
}
