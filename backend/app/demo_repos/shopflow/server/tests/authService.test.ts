import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../src/config/db", () => ({
  pool: { query: vi.fn() },
}));

import jwt from "jsonwebtoken";
import { AuthService } from "../src/auth/AuthService";

const mockedQuery = vi.mocked((await import("../src/config/db")).pool.query);

describe("AuthService", () => {
  beforeEach(() => {
    process.env.JWT_SECRET = "test-secret";
    mockedQuery.mockReset();
  });

  it("rejects login with wrong password", async () => {
    mockedQuery
      .mockResolvedValueOnce({
        rows: [
          {
            id: "u1",
            email: "a@b.com",
            name: "A",
            role: "customer",
            password_hash: "$2a$10$abcdefghijklmnopqrstuv",
          },
        ],
      } as any);
    const service = new AuthService();
    await expect(service.login("a@b.com", "wrong")).rejects.toMatchObject({ status: 401 });
  });

  it("rejects registration for an existing email", async () => {
    mockedQuery.mockResolvedValueOnce({ rows: [{ id: "u1" }] } as any);
    const service = new AuthService();
    await expect(service.register("a@b.com", "password123", "A")).rejects.toMatchObject({ status: 409 });
  });

  it("issues access and refresh tokens on successful registration", async () => {
    mockedQuery
      .mockResolvedValueOnce({ rows: [] } as any)
      .mockResolvedValueOnce({
        rows: [{ id: "u2", email: "new@b.com", name: "New", role: "customer" }],
      } as any);
    const service = new AuthService();
    const result = await service.register("new@b.com", "password123", "New");
    expect(result.accessToken).toBeTruthy();
    expect(result.refreshToken).toBeTruthy();
    const payload = jwt.verify(result.refreshToken, "test-secret") as any;
    expect(payload.type).toBe("refresh");
  });
});
