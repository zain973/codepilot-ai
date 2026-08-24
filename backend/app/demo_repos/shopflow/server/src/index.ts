import { Router, Request, Response, NextFunction } from "express";
import { pool } from "./config/db";
import { authRoutes } from "./routes/authRoutes";
import { productRoutes } from "./routes/productRoutes";
import { cartRoutes } from "./routes/cartRoutes";
import { orderRoutes } from "./routes/orderRoutes";

const app = Router();

app.get("/health", (_req: Request, res: Response) => {
  res.json({ status: "ok", service: "shopflow-api" });
});

app.use("/api/auth", authRoutes);
app.use("/api/products", productRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/orders", orderRoutes);

app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  const status = err.status || 500;
  if (status >= 500) {
    console.error("[shopflow] unhandled error:", err);
  }
  res.status(status).json({ error: status >= 500 ? "Internal server error" : err.message });
});

export async function start() {
  const port = Number(process.env.PORT) || 4000;
  await pool.query("SELECT 1");
  app.listen(port);
  console.log(`ShopFlow API listening on :${port}`);
}
