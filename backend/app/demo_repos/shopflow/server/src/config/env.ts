export function env(name: string, fallback = ""): string {
  const value = process.env[name];
  if (!value && !fallback) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value || fallback;
}

export const config = {
  port: Number(env("PORT", "4000")),
  jwtSecret: env("JWT_SECRET", ""),
  databaseUrl: env("DATABASE_URL", ""),
  stripeKey: env("STRIPE_SECRET_KEY", ""),
  stripeWebhookSecret: env("STRIPE_WEBHOOK_SECRET", ""),
};
