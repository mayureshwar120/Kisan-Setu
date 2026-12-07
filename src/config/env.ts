import { config as loadDotenv } from "dotenv";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";

if (typeof window !== "undefined") {
  throw new Error(
    "SECURITY_VIOLATION: src/config/env.ts contains server secrets and must never be imported in browser code."
  );
}

// Load .env.local first, then .env (useful for drizzle-kit, seed scripts, and standalone CLI runs)
for (const filename of [".env.local", ".env"]) {
  const fullPath = resolve(process.cwd(), filename);
  if (existsSync(fullPath)) {
    loadDotenv({ path: fullPath, override: false });
  }
}

const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z
    .string()
    .min(1, "DATABASE_URL is required")
    .refine(
      (val) => val.startsWith("postgres://") || val.startsWith("postgresql://"),
      "DATABASE_URL must be a valid PostgreSQL connection URL (postgres:// or postgresql://)"
    ),
  DATABASE_SSL: z
    .enum(["true", "false", "require", "no-verify"])
    .default("false"),
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
  TEST_DATABASE_URL: z
    .string()
    .refine(
      (val) =>
        val.length === 0 ||
        val.startsWith("postgres://") ||
        val.startsWith("postgresql://"),
      "TEST_DATABASE_URL must be a valid PostgreSQL connection URL"
    )
    .optional(),
  AUTH_SESSION_SECRET: z.string().optional(),
  ADMIN_TOTP_ENCRYPTION_KEY: z.string().optional(),
  APP_BASE_URL: z.string().url().optional(),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  GOOGLE_REDIRECT_URI: z.string().url().optional(),
  EMAIL_PROVIDER: z.enum(["resend", "dev_mock"]).optional(),
  RESEND_API_KEY: z.string().optional(),
  AUTH_EMAIL_FROM: z.string().optional(),
  SMS_PROVIDER: z.enum(["msg91", "twilio", "dev_mock"]).optional(),
  MSG91_AUTH_KEY: z.string().optional(),
  MSG91_TEMPLATE_ID: z.string().optional(),
  MSG91_SENDER_ID: z.string().optional(),
  TWILIO_ACCOUNT_SID: z.string().optional(),
  TWILIO_AUTH_TOKEN: z.string().optional(),
  TWILIO_FROM_NUMBER: z.string().optional(),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cachedEnv: ServerEnv | null = null;

export function resetServerEnvCacheForTest(): void {
  cachedEnv = null;
}

export function getServerEnv(): ServerEnv {
  if (cachedEnv) return cachedEnv;
  const parsed = serverEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `  - ${i.path.join(".")}: ${i.message}`)
      .join("\n");
    throw new Error(
      `Invalid server environment configuration:\n${issues}\nCopy .env.example to .env.local and configure DATABASE_URL.`
    );
  }
  cachedEnv = parsed.data;
  return cachedEnv;
}
