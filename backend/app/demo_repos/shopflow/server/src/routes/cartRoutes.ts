import { Router } from "express";
import { AuthedRequest, requireAuth } from "../middleware/auth";
import { CartService } from "../services/CartService";

const cartService = new CartService();

export const cartRoutes = Router();

cartRoutes.use(requireAuth);

cartRoutes.get("/", async (req: AuthedRequest, res, next) => {
  try {
    const cart = await cartService.getCart(req.userId!);
    res.json(cart);
  } catch (err) {
    next(err);
  }
});

cartRoutes.post("/items", async (req: AuthedRequest, res, next) => {
  try {
    const { productId, quantity } = req.body;
    if (!productId) {
      return res.status(400).json({ error: "productId is required" });
    }
    const cart = await cartService.addItem(req.userId!, productId, quantity ?? 1);
    res.json(cart);
  } catch (err) {
    next(err);
  }
});

cartRoutes.patch("/items/:itemId", async (req: AuthedRequest, res, next) => {
  try {
    const cart = await cartService.updateQuantity(req.userId!, req.params.itemId, req.body.quantity);
    res.json(cart);
  } catch (err) {
    next(err);
  }
});

cartRoutes.delete("/items/:itemId", async (req: AuthedRequest, res, next) => {
  try {
    const cart = await cartService.removeItem(req.userId!, req.params.itemId);
    res.json(cart);
  } catch (err) {
    next(err);
  }
});
