import { pool } from "../config/db";
import { Cart, CartItem } from "../models/types";

export class CartService {
  async getCart(userId: string): Promise<Cart> {
    const items = await pool.query(
      `SELECT ci.id, ci.product_id, ci.quantity, p.price_cents AS unit_price_cents
       FROM cart_items ci
       JOIN carts c ON c.id = ci.cart_id
       JOIN products p ON p.id = ci.product_id
       WHERE c.user_id = $1`,
      [userId],
    );
    return this.summarize(userId, items.rows);
  }

  async addItem(userId: string, productId: string, quantity: number): Promise<Cart> {
    const cartId = await this.ensureCart(userId);
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw Object.assign(new Error("Quantity must be a positive integer"), { status: 400 });
    }
    const product = await pool.query("SELECT id, stock FROM products WHERE id = $1", [productId]);
    if (product.rows.length === 0) {
      throw Object.assign(new Error("Product not found"), { status: 404 });
    }
    await pool.query(
      `INSERT INTO cart_items (cart_id, product_id, quantity)
       VALUES ($1, $2, $3)
       ON CONFLICT (cart_id, product_id) DO UPDATE SET quantity = cart_items.quantity + $3`,
      [cartId, productId, quantity],
    );
    return this.getCart(userId);
  }

  async updateQuantity(userId: string, itemId: string, quantity: number): Promise<Cart> {
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw Object.assign(new Error("Quantity must be a positive integer"), { status: 400 });
    }
    const cartId = await this.ensureCart(userId);
    await pool.query("UPDATE cart_items SET quantity = $1 WHERE id = $2 AND cart_id = $3", [quantity, itemId, cartId]);
    return this.getCart(userId);
  }

  async removeItem(userId: string, itemId: string): Promise<Cart> {
    const cartId = await this.ensureCart(userId);
    await pool.query("DELETE FROM cart_items WHERE id = $1 AND cart_id = $2", [itemId, cartId]);
    return this.getCart(userId);
  }

  private async ensureCart(userId: string): Promise<string> {
    let result = await pool.query("SELECT id FROM carts WHERE user_id = $1", [userId]);
    if (result.rows.length > 0) {
      return result.rows[0].id;
    }
    result = await pool.query("INSERT INTO carts (user_id) VALUES ($1) RETURNING id", [userId]);
    return result.rows[0].id;
  }

  private summarize(userId: string, rows: any[]): Cart {
    const items: CartItem[] = rows;
    const subtotalCents = items.reduce((sum, i) => sum + i.unit_price_cents * i.quantity, 0);
    // NOTE: discount rule duplicated with OrderService.applyDiscount — keep in sync!
    const discountCents = subtotalCents >= 100_00 ? Math.round(subtotalCents * 0.1) : 0;
    return {
      userId,
      items,
      subtotalCents,
      discountCents,
      totalCents: subtotalCents - discountCents,
    };
  }
}
