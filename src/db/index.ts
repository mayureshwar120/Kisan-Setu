import { Pool, type PoolConfig } from "pg";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { getServerEnv } from "@/config/env";
import { formatSafeDbErrorLog } from "./errorLog";
import * as schema from "./schema";

if (typeof window !== "undefined") {
  throw new Error(
    "SECURITY_VIOLATION: src/db/index.ts must only be used on the server."
  );
}

type GlobalWithDb = typeof globalThis & {
  __kisansetuPool?: Pool;
  __kisansetuDb?: NodePgDatabase<typeof schema>;
};

const globalForDb = globalThis as GlobalWithDb;

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

function resolveSslConfig(
  sslSetting: "true" | "false" | "require" | "no-verify",
  connectionString: string
): PoolConfig["ssl"] {
  if (sslSetting === "no-verify") {
    return { rejectUnauthorized: false };
  }
  if (
    sslSetting === "true" ||
    sslSetting === "require" ||
    connectionString.includes("sslmode=require") ||
    connectionString.includes("sslmode=verify-full")
  ) {
    return { rejectUnauthorized: true };
  }
  return undefined;
}

export function createPoolFromUrl(
  connectionString: string,
  options?: {
    max?: number;
    sslMode?: "true" | "false" | "require" | "no-verify";
  }
): Pool {
  const pool = new Pool({
    connectionString,
    max: options?.max ?? 10,
    connectionTimeoutMillis: 10_000,
    idleTimeoutMillis: 30_000,
    allowExitOnIdle: process.env.NODE_ENV === "test",
    ssl: resolveSslConfig(options?.sslMode ?? "false", connectionString),
  });

  // Prevent unhandled error events from crashing the process when a hosted DB closes idle sockets
  pool.on("error", (err) => {
    console.error("[db:pool] Idle client error", formatSafeDbErrorLog(err));
  });

  return pool;
}

export function getPool(): Pool {
  if (!globalForDb.__kisansetuPool) {
    const env = getServerEnv();
    globalForDb.__kisansetuPool = createPoolFromUrl(env.DATABASE_URL, {
      max: env.DATABASE_POOL_MAX,
      sslMode: env.DATABASE_SSL,
    });
  }
  return globalForDb.__kisansetuPool;
}

export function getDb(): NodePgDatabase<typeof schema> {
  if (!globalForDb.__kisansetuDb) {
    globalForDb.__kisansetuDb = drizzle(getPool(), { schema });
  }
  return globalForDb.__kisansetuDb;
}

export async function closeDb(): Promise<void> {
  if (globalForDb.__kisansetuPool) {
    await globalForDb.__kisansetuPool.end();
    globalForDb.__kisansetuPool = undefined;
    globalForDb.__kisansetuDb = undefined;
  }
}

export { schema };
