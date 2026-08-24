import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { pool } from "../config/db";

const ACCESS_TTL = "15m";
const REFRESH_TTL_DAYS = 7;

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export class AuthService {
  private secret = process.env.JWT_SECRET || "";

  async register(email: string, password: string, name: string) {
    const exists = await pool.query("SELECT id FROM users WHERE email = $1", [email]);
    if (exists.rows.length > 0) {
      throw Object.assign(new Error("Email already registered"), { status: 409 });
    }
    const hash = await bcrypt.hash(password, 10);
    const result = await pool.query(
      "INSERT INTO users (email, password_hash, name, role) VALUES ($1, $2, $3, 'customer') RETURNING id, email, name, role",
      [email, hash, name],
    );
    return this.issueTokens(result.rows[0]);
  }

  async login(email: string, password: string) {
    const result = await pool.query("SELECT * FROM users WHERE email = $1", [email]);
    const user = result.rows[0];
    if (!user) {
      throw Object.assign(new Error("Invalid credentials"), { status: 401 });
    }
    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      throw Object.assign(new Error("Invalid credentials"), { status: 401 });
    }
    return this.issueTokens({ id: user.id, email: user.email, name: user.name, role: user.role });
  }

  async refresh(refreshToken: string) {
    let payload: any;
    try {
      payload = jwt.verify(refreshToken, this.secret);
    } catch {
      throw Object.assign(new Error("Invalid refresh token"), { status: 401 });
    }
    if (payload.type !== "refresh") {
      throw Object.assign(new Error("Wrong token type"), { status: 401 });
    }
    const result = await pool.query("SELECT id, email, name, role FROM users WHERE id = $1", [payload.sub]);
    const user = result.rows[0];
    if (!user) {
      throw Object.assign(new Error("User no longer exists"), { status: 401 });
    }
    return this.issueTokens(user);
  }

  private issueTokens(user: { id: string; email: string; name: string; role: string }): TokenPair & { user: any } {
    const accessToken = jwt.sign({ sub: user.id, email: user.email, role: user.role }, this.secret, {
      expiresIn: ACCESS_TTL,
    });
    const refreshToken = jwt.sign({ sub: user.id, type: "refresh" }, this.secret, {
      expiresIn: `${REFRESH_TTL_DAYS}d`,
    });
    return { accessToken, refreshToken, user };
  }
}
