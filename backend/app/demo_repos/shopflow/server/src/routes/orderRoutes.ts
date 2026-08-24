import { Router } from "express";
import { AuthedRequest, requireAuth } from "../middleware/auth";
import { OrderService } from "../services/OrderService";

const orderService = new OrderService();

export const orderRoutes = Router();

orderRoutes.use(requireAuth);

orderRoutes.post("/checkout", async (req: AuthedRequest, res, next) => {
  try {
    const { paymentMethodId } = req.body;
    if (!paymentMethodId) {
      return res.status(400).json({ error: "paymentMethodId is required" });
    }
    const order = await orderService.checkout(req.userId!, paymentMethodId);
    res.status(201).json(order);
  } catch (err) {
    next(err);
  }
});

orderRoutes.get("/", async (req: AuthedRequest, res, next) => {
  try {
    const orders = await orderService.listForUser(req.userId!);
    res.json(orders);
  } catch (err) {
    next(err);
  }
});

orderRoutes.get("/:id", async (req: AuthedRequest, res, next) => {
  try {
    const order = await orderService.getById(req.userId!, req.params.id);
    if (!order) {
      return res.status(404).json({ error: "Order not found" });
    }
    res.json(order);
  } catch (err) {
    next(err);
  }
});
