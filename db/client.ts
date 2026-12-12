import { Pool, type PoolClient } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { HttpError } from "@/lib/authz/errors";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as {
  trustvaultPool?: Pool;
  trustvaultDb?: ReturnType<typeof drizzle<typeof schema>>;
};

export function normalizePgConnectionString(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const sslMode = parsed.searchParams.get("sslmode");
    const hasLibpqCompat = parsed.searchParams.has("uselibpqcompat");
    if (
      !hasLibpqCompat &&
      (sslMode === "require" || sslMode === "prefer" || sslMode === "verify-ca")
    ) {
      parsed.searchParams.set("sslmode", "verify-full");
      return parsed.toString();
    }
  } catch {
    // Return raw URL if non-standard connection string format
  }
  return rawUrl;
}

function createPool(): Pool {
  const rawUrl = process.env.DATABASE_URL;
  if (!rawUrl) {
    throw new Error("DATABASE_URL environment variable is not set");
  }

  const connectionString = normalizePgConnectionString(rawUrl);

  return new Pool({
    connectionString,
    max: 15,
    idleTimeoutMillis: 300_000,
    connectionTimeoutMillis: 10_000,
    ssl: connectionString.includes("localhost")
      ? undefined
      : { rejectUnauthorized: true },
  });
}

export function getPool(): Pool {
  if (!globalForDb.trustvaultPool) {
    globalForDb.trustvaultPool = createPool();
  }
  return globalForDb.trustvaultPool;
}

function getDbInstance(): ReturnType<typeof drizzle<typeof schema>> {
  if (!globalForDb.trustvaultDb) {
    globalForDb.trustvaultDb = drizzle(getPool(), { schema });
  }
  return globalForDb.trustvaultDb;
}

export const db = new Proxy({} as ReturnType<typeof drizzle<typeof schema>>, {
  get(_target, prop, receiver) {
    return Reflect.get(getDbInstance(), prop, receiver);
  },
});

export type DbClient = ReturnType<typeof drizzle<typeof schema>>;
export type DbTransaction = Parameters<Parameters<DbClient["transaction"]>[0]>[0];

interface PgLikeError {
  code?: string;
  message?: string;
  detail?: string;
  hint?: string;
  constraint?: string;
  table?: string;
  column?: string;
}

export function extractDbErrorDetails(err: unknown): PgLikeError | null {
  if (!err || typeof err !== "object" || err instanceof HttpError) return null;
  const record = err as { cause?: unknown; code?: unknown; message?: unknown };
  const target =
    record.cause && typeof record.cause === "object"
      ? (record.cause as PgLikeError)
      : (record as PgLikeError);
  if (target instanceof HttpError) return null;
  const hasSqlState =
    typeof target.code === "string" && /^[0-9A-Z]{5}$/.test(target.code);
  if (
    hasSqlState ||
    typeof target.detail === "string" ||
    typeof target.constraint === "string" ||
    typeof target.table === "string"
  ) {
    return target;
  }
  return null;
}

export async function withTransaction<T>(
  fn: (tx: DbTransaction, client?: PoolClient) => Promise<T>
): Promise<T> {
  const instance = drizzle(getPool(), { schema });
  try {
    return await instance.transaction(async (tx) => fn(tx));
  } catch (err) {
    if (err instanceof HttpError) {
      throw err;
    }
    const pgErr = extractDbErrorDetails(err);
    if (pgErr) {
      console.error("[TrustVault] Database error:", {
        code: pgErr.code,
        message: pgErr.message,
        detail: pgErr.detail,
        hint: pgErr.hint,
        table: pgErr.table,
        column: pgErr.column,
        constraint: pgErr.constraint,
      });
      const baseMsg = err instanceof Error ? err.message : "Database error";
      const pgDetail = [pgErr.code, pgErr.message, pgErr.detail]
        .filter(Boolean)
        .join(" — ");
      if (pgDetail && !baseMsg.includes(pgDetail)) {
        throw new Error(`${baseMsg}\nPostgres error: ${pgDetail}`, {
          cause: err,
        });
      }
    }
    throw err;
  }
}

