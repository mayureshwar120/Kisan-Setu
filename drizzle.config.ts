import { defineConfig } from "drizzle-kit";
import { config as loadDotenv } from "dotenv";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

for (const filename of [".env.local", ".env"]) {
  const fullPath = resolve(process.cwd(), filename);
  if (existsSync(fullPath)) {
    loadDotenv({ path: fullPath, override: false });
  }
}

export default defineConfig({
  schema: "./src/db/schema/index.ts",
  out: "./src/db/migrations",
  dialect: "postgresql",
  dbCredentials: {
    url:
      process.env.DATABASE_URL ??
      "postgresql://kisansetu:kisansetu_dev_password@localhost:5432/kisansetu",
  },
  verbose: true,
  strict: true,
});
