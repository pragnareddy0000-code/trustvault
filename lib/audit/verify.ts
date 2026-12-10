import crypto from "node:crypto";
import { getPool } from "@/db/client";

export interface AuditVerificationResult {
  ok: boolean;
  totalEntries: number;
  headHash: string | null;
  brokenSeq: number | null;
  reason: string | null;
}

interface RawAuditRow {
  seq: string | number;
  prev_hash: string;
  entry_hash: string;
  actor_id: string | null;
  actor_email: string | null;
  action: string;
  document_id: string | null;
  share_id: string | null;
  metadata_text: string;
  created_at_utc: string;
}

const GENESIS_HASH = "0".repeat(64);

/**
 * Independently recomputes the SHA-256 hash chain across all rows in audit_log.
 * Uses the exact canonical field formatting produced by the Postgres BEFORE INSERT trigger
 * and verifies hashes in Node.js crypto.
 */
export async function verifyAuditChain(): Promise<AuditVerificationResult> {
  const pool = getPool();
  const res = await pool.query<RawAuditRow>(
    `SELECT seq,
            prev_hash,
            entry_hash,
            actor_id,
            actor_email,
            action,
            document_id::text AS document_id,
            share_id::text AS share_id,
            metadata::text AS metadata_text,
            to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at_utc
       FROM audit_log
      ORDER BY seq ASC`
  );

  const rows = res.rows;
  if (rows.length === 0) {
    return {
      ok: true,
      totalEntries: 0,
      headHash: null,
      brokenSeq: null,
      reason: null,
    };
  }

  let expectedPrevHash = GENESIS_HASH;
  let lastSeq: number | null = null;

  for (const row of rows) {
    const seqNum = Number(row.seq);

    if (lastSeq !== null && seqNum !== lastSeq + 1) {
      return {
        ok: false,
        totalEntries: rows.length,
        headHash: row.entry_hash,
        brokenSeq: seqNum,
        reason: `Sequence gap detected between ${lastSeq} and ${seqNum}`,
      };
    }

    if (row.prev_hash !== expectedPrevHash) {
      return {
        ok: false,
        totalEntries: rows.length,
        headHash: row.entry_hash,
        brokenSeq: seqNum,
        reason: `prev_hash mismatch at seq ${seqNum}`,
      };
    }

    const payload = [
      String(seqNum),
      row.prev_hash,
      row.actor_id ?? "",
      row.actor_email ?? "",
      row.action,
      row.document_id ?? "",
      row.share_id ?? "",
      row.metadata_text,
      row.created_at_utc,
    ].join("|");

    const recomputed = crypto
      .createHash("sha256")
      .update(payload, "utf8")
      .digest("hex");

    if (row.entry_hash !== recomputed) {
      return {
        ok: false,
        totalEntries: rows.length,
        headHash: row.entry_hash,
        brokenSeq: seqNum,
        reason: `entry_hash mismatch at seq ${seqNum} (row contents modified)`,
      };
    }

    expectedPrevHash = row.entry_hash;
    lastSeq = seqNum;
  }

  return {
    ok: true,
    totalEntries: rows.length,
    headHash: expectedPrevHash,
    brokenSeq: null,
    reason: null,
  };
}

