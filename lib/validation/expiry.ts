import { sql } from "drizzle-orm";
import { z } from "zod";
import type { DbTransaction } from "@/db/client";
import { UnprocessableEntityError } from "@/lib/authz/errors";

const isoDateStringSchema = z
  .string()
  .trim()
  .datetime({ offset: true, message: "expiresAt must be a valid ISO-8601 timestamp" });

/**
 * Parses raw `expiresAt` input before entering a DB transaction.
 * Rejects malformed date strings with 422 UnprocessableEntityError.
 * Returns:
 * - `undefined` when omitted (no change in PATCH)
 * - `null` when explicitly cleared ("no expiry")
 * - `Date` when a valid timestamp string was provided
 */
export function parseShareExpiryInput(
  raw: unknown
): Date | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null || raw === "") return null;

  if (typeof raw !== "string") {
    throw new UnprocessableEntityError(
      "expiresAt must be an ISO-8601 date string or null"
    );
  }

  // Also accept ISO strings ending in Z or offsets, or standard parseable ISO strings
  const strictIso = isoDateStringSchema.safeParse(raw);
  const parsedMs = Date.parse(raw);
  if (!strictIso.success && (Number.isNaN(parsedMs) || !raw.includes("T"))) {
    throw new UnprocessableEntityError(
      "expiresAt must be a valid ISO-8601 date string"
    );
  }
  if (Number.isNaN(parsedMs)) {
    throw new UnprocessableEntityError(
      "expiresAt must be a valid ISO-8601 date string"
    );
  }

  return new Date(parsedMs);
}

/**
 * Validates a parsed expiry Date strictly against the Postgres database clock (`now()`).
 * Must be strictly in the future (`> now()`) and at most 365 days ahead.
 * Throws 422 UnprocessableEntityError otherwise.
 */
export async function assertExpiryWithinDbBounds(
  tx: DbTransaction,
  expiresAt: Date
): Promise<Date> {
  const iso = expiresAt.toISOString();
  const result = await tx.execute<{
    is_future: boolean;
    within_max: boolean;
  }>(sql`
    SELECT
      (${iso}::timestamptz > now()) AS is_future,
      (${iso}::timestamptz <= now() + interval '365 days 5 seconds') AS within_max
  `);

  const row = result.rows[0];
  if (!row?.is_future) {
    throw new UnprocessableEntityError(
      "Share expiry must be in the future"
    );
  }
  if (!row.within_max) {
    throw new UnprocessableEntityError(
      "Share expiry cannot be more than 365 days in the future"
    );
  }

  return expiresAt;
}
