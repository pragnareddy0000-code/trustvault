import { Pool } from "pg";
import { normalizePgConnectionString } from "../db/client";
import { verifyAuditRows, type RawAuditRow } from "../lib/audit/verify";
import { loadEnvFiles } from "./load-env";

async function tableExists(
  pool: Pool,
  schema: string,
  table: string
): Promise<boolean> {
  const res = await pool.query<{ exists: boolean }>(
    `SELECT EXISTS (
       SELECT 1
         FROM information_schema.tables
        WHERE table_schema = $1
          AND table_name = $2
     ) AS exists`,
    [schema, table]
  );
  return Boolean(res.rows[0]?.exists);
}

async function main() {
  loadEnvFiles();
  const confirm = process.argv.includes("--confirm");

  const rawUrl = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
  if (!rawUrl) {
    throw new Error(
      "MIGRATION_DATABASE_URL or DATABASE_URL must be set in .env.local"
    );
  }
  const url = normalizePgConnectionString(rawUrl);

  const pool = new Pool({
    connectionString: url,
    ssl: url.includes("localhost") ? undefined : { rejectUnauthorized: true },
  });

  try {
    const adminRes = await pool.query<{ id: string; email: string }>(
      `SELECT id, lower(email) AS email
         FROM profiles
        WHERE role = 'admin'
          AND lower(email) NOT LIKE '%@test.trustvault.local'
        ORDER BY created_at ASC`
    );

    if (adminRes.rows.length === 0) {
      throw new Error(
        "No admin profile found (profiles.role = 'admin'). Aborting to prevent deleting all accounts."
      );
    }

    const adminIds = adminRes.rows.map((r) => r.id);
    const adminEmails = adminRes.rows.map((r) => r.email);

    console.log(
      `Admin login credentials to preserve (${adminIds.length}):`,
      adminEmails.join(", ")
    );

    const hasFolders = await tableExists(pool, "public", "folders");
    const hasPendingSignups = await tableExists(pool, "public", "pending_signups");
    const hasCheckpoints = await tableExists(pool, "public", "audit_checkpoints");
    const hasNeonAuthUser = await tableExists(pool, "neon_auth", "user");

    const preview = await pool.query<{
      non_admin_profiles_to_delete: string;
      folders_to_delete: string;
      documents_to_delete: string;
      shares_to_delete: string;
      audit_logs_to_delete: string;
      sessions_seen_to_delete: string;
      pw_attempts_to_delete: string;
    }>(
      `SELECT
        (SELECT count(*) FROM profiles WHERE NOT (id = ANY($1::text[])))::text AS non_admin_profiles_to_delete,
        ${hasFolders ? "(SELECT count(*) FROM folders)::text" : "'0'"} AS folders_to_delete,
        (SELECT count(*) FROM documents)::text AS documents_to_delete,
        (SELECT count(*) FROM shares)::text AS shares_to_delete,
        (SELECT count(*) FROM audit_log)::text AS audit_logs_to_delete,
        (SELECT count(*) FROM session_seen)::text AS sessions_seen_to_delete,
        (SELECT count(*) FROM password_change_attempts)::text AS pw_attempts_to_delete`,
      [adminIds]
    );

    console.log("Summary of records to delete (all non-credential data + all non-admin accounts):", preview.rows[0]);

    if (!confirm) {
      console.log(
        "\nDRY RUN ONLY — nothing was deleted. Re-run with --confirm to execute:\n" +
          "  npx tsx scripts/purge-non-admin.ts --confirm"
      );
      return;
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      await client.query(`DELETE FROM shares`);
      await client.query(`DELETE FROM documents`);
      if (hasFolders) {
        await client.query(`DELETE FROM folders`);
      }
      await client.query(`DELETE FROM password_change_attempts`);
      await client.query(`DELETE FROM session_seen`);

      if (hasPendingSignups) {
        await client.query(`DELETE FROM pending_signups`);
      }

      if (hasCheckpoints) {
        await client.query(`DELETE FROM audit_checkpoints`);
      }

      await client.query(
        `DELETE FROM profiles WHERE NOT (id = ANY($1::text[]))`,
        [adminIds]
      );

      // Temporarily drop audit_log immutability triggers to wipe all audit_log entries,
      // reset sequence to 1, and immediately restore triggers.
      await client.query(
        `DROP TRIGGER IF EXISTS trg_audit_log_no_update_delete ON audit_log`
      );
      await client.query(
        `DROP TRIGGER IF EXISTS trg_audit_log_no_truncate ON audit_log`
      );

      await client.query(`DELETE FROM audit_log`);
      await client.query(`SELECT setval('audit_log_seq_seq', 1, false)`);

      await client.query(`
        CREATE TRIGGER trg_audit_log_no_update_delete
          BEFORE UPDATE OR DELETE ON audit_log
          FOR EACH ROW
          EXECUTE FUNCTION trustvault_audit_block_mutation()
      `);
      await client.query(`
        CREATE TRIGGER trg_audit_log_no_truncate
          BEFORE TRUNCATE ON audit_log
          FOR EACH STATEMENT
          EXECUTE FUNCTION trustvault_audit_block_mutation()
      `);

      if (hasNeonAuthUser) {
        await client.query("SAVEPOINT sp_neon_auth");
        try {
          if (await tableExists(pool, "neon_auth", "session")) {
            await client.query(
              `DELETE FROM neon_auth.session WHERE NOT ("userId"::text = ANY($1::text[]))`,
              [adminIds]
            );
          }
          if (await tableExists(pool, "neon_auth", "account")) {
            await client.query(
              `DELETE FROM neon_auth.account WHERE NOT ("userId"::text = ANY($1::text[]))`,
              [adminIds]
            );
          }
          if (await tableExists(pool, "neon_auth", "verification")) {
            await client.query(`DELETE FROM neon_auth.verification`);
          }
          await client.query(
            `DELETE FROM neon_auth."user" WHERE NOT (id::text = ANY($1::text[]))`,
            [adminIds]
          );
          await client.query("RELEASE SAVEPOINT sp_neon_auth");
        } catch (err) {
          await client.query("ROLLBACK TO SAVEPOINT sp_neon_auth");
          console.warn(
            "Warning: Could not purge non-admin neon_auth rows automatically (remove any leftover non-admin users in Neon Console -> Auth if needed):",
            (err as Error).message
          );
        }
      }

      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      throw err;
    } finally {
      client.release();
    }

    const auditRowsRes = await pool.query<RawAuditRow>(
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

    const verification = verifyAuditRows(auditRowsRes.rows);
    console.log("Purge complete. Only admin login credentials remain. Audit chain check:", verification);
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Purge failed:", err);
  process.exit(1);
});
