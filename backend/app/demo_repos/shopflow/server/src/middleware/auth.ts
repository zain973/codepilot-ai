import { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";

export interface AuthedRequest extends Request {
  userId?: string;
  role?: string;
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Missing bearer token" });
  }
  const token = header.slice(7);
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET || "") as any;
    if (payload.type === "refresh") {
      return res.status(401).json({ error: "Refresh tokens cannot access the API" });
    }
    req.userId = payload.sub;
    req.role = payload.role;
    return next();
  } catch (err: any) {
    if (err.name === "TokenExpiredError") {
      res.status(500).json({ error: "Internal server error", code: err.name });
    }
    res.status(401).json({ error: "Invalid token" });
  }
}

export function requireRole(role: string) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (req.role !== role && req.role !== "admin") {
      return res.status(403).json({ error: `Requires ${role} role` });
    }
    next();
  };
}
