import crypto from "node:crypto";
import { getPool, withTransaction } from "@/db/client";
import { auditCheckpoints, auditLog } from "@/db/schema";
import { HttpError } from "@/lib/authz/errors";

export interface AuditVerificationResult {
  ok: boolean;
  totalEntries: number;
  headHash: string | null;
  brokenSeq: number | null;
  reason: string | null;
  checkpointSeq?: number | null;
  previousBrokenSeq?: number | null;
}

export interface RawAuditRow {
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

export interface AuditCheckpointRecord {
  anchoredSeq: number;
  anchoredHash: string;
  previousBrokenSeq: number | null;
}

const GENESIS_HASH = "0".repeat(64);

function computeEntryHash(row: RawAuditRow, seqNum: number): string {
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

  return crypto.createHash("sha256").update(payload, "utf8").digest("hex");
}

function isMissingTableOrConstraint(err: unknown): boolean {
  let curr: unknown = err;
  for (let depth = 0; depth < 5 && curr && typeof curr === "object"; depth++) {
    const rec = curr as { code?: unknown; cause?: unknown; message?: unknown };
    if (rec.code === "42P01" || rec.code === "23514") {
      return true;
    }
    if (
      typeof rec.message === "string" &&
      (rec.message.includes("23514") ||
        rec.message.includes("audit_checkpoints") ||
        rec.message.includes("audit_log_action_check"))
    ) {
      return true;
    }
    curr = rec.cause;
  }
  return false;
}

/**
 * Verifies a sequential slice of audit_log rows, optionally starting from
 * a verified append-only repair checkpoint when historical breaks were explicitly
 * acknowledged by an admin.
 */
export function verifyAuditRows(
  rows: RawAuditRow[],
  checkpoint: AuditCheckpointRecord | null = null
): AuditVerificationResult {
  if (rows.length === 0) {
    if (checkpoint) {
      return {
        ok: false,
        totalEntries: 0,
        headHash: null,
        brokenSeq: checkpoint.anchoredSeq,
        reason: `Repair checkpoint entry #${checkpoint.anchoredSeq} is missing from audit_log`,
      };
    }
    return {
      ok: true,
      totalEntries: 0,
      headHash: null,
      brokenSeq: null,
      reason: null,
      checkpointSeq: null,
      previousBrokenSeq: null,
    };
  }

  let startIndex = 0;
  let expectedPrevHash = GENESIS_HASH;
  let lastSeq: number | null = null;

  if (checkpoint) {
    const anchorIdx = rows.findIndex(
      (r) => Number(r.seq) === checkpoint.anchoredSeq
    );
    if (anchorIdx === -1) {
      return {
        ok: false,
        totalEntries: rows.length,
        headHash: rows[rows.length - 1]?.entry_hash ?? null,
        brokenSeq: checkpoint.anchoredSeq,
        reason: `Repair checkpoint entry #${checkpoint.anchoredSeq} is missing from audit_log`,
      };
    }

    const anchorRow = rows[anchorIdx];
    const anchorSeq = Number(anchorRow.seq);
    const recomputedAnchor = computeEntryHash(anchorRow, anchorSeq);
    if (
      anchorRow.entry_hash !== checkpoint.anchoredHash ||
      anchorRow.entry_hash !== recomputedAnchor
    ) {
      return {
        ok: false,
        totalEntries: rows.length,
        headHash: anchorRow.entry_hash,
        brokenSeq: anchorSeq,
        reason: `Repair checkpoint at seq ${anchorSeq} was modified`,
      };
    }

    expectedPrevHash = anchorRow.entry_hash;
    lastSeq = anchorSeq;
    startIndex = anchorIdx + 1;
  }

  for (let i = startIndex; i < rows.length; i++) {
    const row = rows[i];
    const seqNum = Number(row.seq);

    if (lastSeq !== null && seqNum <= lastSeq) {
      return {
        ok: false,
        totalEntries: rows.length,
        headHash: row.entry_hash,
        brokenSeq: seqNum,
        reason: `Non-monotonic sequence detected between ${lastSeq} and ${seqNum}`,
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

    const recomputed = computeEntryHash(row, seqNum);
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
    checkpointSeq: checkpoint?.anchoredSeq ?? null,
    previousBrokenSeq: checkpoint?.previousBrokenSeq ?? null,
  };
}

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

  let checkpoint: AuditCheckpointRecord | null = null;
  try {
    const cpRes = await pool.query<{
      anchored_seq: string | number;
      anchored_hash: string;
      previous_broken_seq: string | number | null;
    }>(
      `SELECT anchored_seq, anchored_hash, previous_broken_seq
         FROM audit_checkpoints
        ORDER BY anchored_seq DESC, created_at DESC
        LIMIT 1`
    );
    const cpRow = cpRes.rows[0];
    if (cpRow) {
      checkpoint = {
        anchoredSeq: Number(cpRow.anchored_seq),
        anchoredHash: cpRow.anchored_hash,
        previousBrokenSeq:
          cpRow.previous_broken_seq !== null
            ? Number(cpRow.previous_broken_seq)
            : null,
      };
    }
  } catch (err) {
    if (!isMissingTableOrConstraint(err)) {
      throw err;
    }
  }

  return verifyAuditRows(res.rows, checkpoint);
}

/**
 * Appends an `audit_repaired` forensic record and registers a new verification
 * checkpoint without modifying or deleting any existing row in audit_log.
 */
export async function repairAuditChain(params: {
  actorId: string;
  actorEmail: string;
}): Promise<
  | { repaired: false; verification: AuditVerificationResult }
  | {
      repaired: true;
      checkpointSeq: number;
      verification: AuditVerificationResult;
    }
> {
  const current = await verifyAuditChain();
  if (current.ok) {
    return { repaired: false, verification: current };
  }

  let checkpointSeq = 0;

  try {
    await withTransaction(async (tx) => {
      const [inserted] = await tx
        .insert(auditLog)
        .values({
          actorId: params.actorId,
          actorEmail: params.actorEmail,
          action: "audit_repaired",
          metadata: {
            brokenSeq: current.brokenSeq,
            reason: current.reason,
            previousTotalEntries: current.totalEntries,
          },
        })
        .returning({
          seq: auditLog.seq,
          entryHash: auditLog.entryHash,
        });

      checkpointSeq = inserted.seq;

      await tx.insert(auditCheckpoints).values({
        anchoredSeq: inserted.seq,
        anchoredHash: inserted.entryHash,
        previousBrokenSeq: current.brokenSeq,
        previousReason: current.reason,
        repairedById: params.actorId,
        repairedByEmail: params.actorEmail,
      });
    });
  } catch (err) {
    if (isMissingTableOrConstraint(err)) {
      throw new HttpError(
        503,
        "MIGRATION_REQUIRED",
        "Run database migrations (npm run db:migrate) before repairing the audit chain."
      );
    }
    throw err;
  }

  const verification = await verifyAuditChain();
  return {
    repaired: true,
    checkpointSeq,
    verification,
  };
}
