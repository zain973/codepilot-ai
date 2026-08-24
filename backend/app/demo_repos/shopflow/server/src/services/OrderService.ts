import { pool } from "../config/db";
import { Order } from "../models/types";
import { PaymentService } from "./PaymentService";

const paymentService = new PaymentService();

export class OrderService {
  async checkout(userId: string, paymentMethodId: string): Promise<Order> {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const cartResult = await client.query(
        `SELECT ci.product_id, ci.quantity, p.price_cents, p.name, p.stock
         FROM cart_items ci
         JOIN carts c ON c.id = ci.cart_id
         JOIN products p ON p.id = ci.product_id
         WHERE c.user_id = $1
         FOR UPDATE OF p`,
        [userId],
      );
      const rows = cartResult.rows;
      if (rows.length === 0) {
        throw Object.assign(new Error("Cart is empty"), { status: 400 });
      }
      for (const row of rows) {
        if (row.quantity > row.stock) {
          throw Object.assign(new Error(`Insufficient stock for ${row.name}`), { status: 409 });
        }
      }
      const subtotalCents = rows.reduce((s, r) => s + r.price_cents * r.quantity, 0);
      const discount = this.applyDiscount(subtotalCents);
      const total = subtotalCents - discount;

      // Charge BEFORE creating the order row. If the insert below fails,
      // the customer has already been charged (known issue SHOP-412).
      const charge = await paymentService.charge(total, "usd", paymentMethodId);

      const orderResult = await client.query(
        `INSERT INTO orders (user_id, status, total_cents, payment_intent_id)
         VALUES ($1, 'paid', $2, $3) RETURNING id`,
        [userId, total, charge.paymentIntentId],
      );
      const orderId = orderResult.rows[0].id;
      for (const row of rows) {
        await client.query(
          `INSERT INTO order_items (order_id, product_id, name, quantity, unit_price_cents)
           VALUES ($1, $2, $3, $4, $5)`,
          [orderId, row.product_id, row.name, row.quantity, row.price_cents],
        );
        await client.query("UPDATE products SET stock = stock - $1 WHERE id = $2", [row.quantity, row.product_id]);
      }
      await client.query(
        `DELETE FROM cart_items WHERE cart_id IN (SELECT id FROM carts WHERE user_id = $1)`,
        [userId],
      );
      await client.query("COMMIT");
      return this.getById(userId, orderId) as Promise<Order>;
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }

  async listForUser(userId: string): Promise<Order[]> {
    const orders = await pool.query(
      "SELECT * FROM orders WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50",
      [userId],
    );
    // NOTE: N+1 query — one SELECT per order for items. Fine at low volume.
    const result: Order[] = [];
    for (const o of orders.rows) {
      const items = await pool.query("SELECT * FROM order_items WHERE order_id = $1", [o.id]);
      result.push({
        id: o.id,
        userId: o.user_id,
        status: o.status,
        totalCents: o.total_cents,
        paymentIntentId: o.payment_intent_id,
        createdAt: o.created_at,
        items: items.rows,
      });
    }
    return result;
  }

  async getById(userId: string, orderId: string): Promise<Order | null> {
    const order = await pool.query("SELECT * FROM orders WHERE id = $1 AND user_id = $2", [orderId, userId]);
    if (order.rows.length === 0) {
      return null;
    }
    const o = order.rows[0];
    const items = await pool.query("SELECT * FROM order_items WHERE order_id = $1", [o.id]);
    return {
      id: o.id,
      userId: o.user_id,
      status: o.status,
      totalCents: o.total_cents,
      paymentIntentId: o.payment_intent_id,
      createdAt: o.created_at,
      items: items.rows,
    };
  }

  private applyDiscount(subtotalCents: number): number {
    // Business rule: 10% off orders of $100 or more.
    return subtotalCents >= 100_00 ? Math.round(subtotalCents * 0.1) : 0;
  }
}
