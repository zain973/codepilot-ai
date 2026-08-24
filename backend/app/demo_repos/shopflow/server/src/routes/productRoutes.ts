import { Router } from "express";
import { ProductService } from "../services/ProductService";

const productService = new ProductService();

export const productRoutes = Router();

productRoutes.get("/", async (req, res, next) => {
  try {
    const page = Number(req.query.page) || 1;
    const limit = Math.min(Number(req.query.limit) || 20, 100);
    const category = req.query.category as string | undefined;
    const products = await productService.list({ page, limit, category });
    res.json(products);
  } catch (err) {
    next(err);
  }
});

productRoutes.get("/:id", async (req, res, next) => {
  try {
    const product = await productService.getById(req.params.id);
    if (!product) {
      return res.status(404).json({ error: "Product not found" });
    }
    res.json(product);
  } catch (err) {
    next(err);
  }
});

productRoutes.post("/search", async (req, res, next) => {
  try {
    const { query } = req.body;
    const products = await productService.search(query);
    res.json(products);
  } catch (err) {
    next(err);
  }
});
