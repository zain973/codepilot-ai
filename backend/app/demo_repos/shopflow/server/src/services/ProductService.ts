import { pool } from "../config/db";

export interface ProductRow {
  id: string;
  sku: string;
  name: string;
  description: string;
  price_cents: number;
  category: string;
  stock: number;
}

export class ProductService {
  async list({ page, limit, category }: { page: number; limit: number; category?: string }) {
    const offset = (page - 1) * limit;
    const params: any[] = [];
    let where = "";
    if (category) {
      where = "WHERE category = $1";
      params.push(category);
    }
    const result = await pool.query(
      `SELECT * FROM products ${where} ORDER BY name LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset],
    );
    const count = await pool.query(`SELECT COUNT(*) FROM products ${where}`, params);
    return {
      products: result.rows,
      page,
      total: Number(count.rows[0].count),
    };
  }

  async getById(id: string) {
    const result = await pool.query("SELECT * FROM products WHERE id = $1", [id]);
    return result.rows[0] || null;
  }

  async search(query: string) {
    if (!query || query.trim().length < 2) {
      return [];
    }
    const result = await pool.query(
      `SELECT * FROM products
       WHERE name ILIKE $1 OR description ILIKE $1
       ORDER BY similarity(name, $2) DESC NULLS LAST
       LIMIT 20`,
      [`%${query}%`, query],
    );
    return result.rows;
  }
}
