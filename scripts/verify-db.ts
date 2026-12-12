import { Pool } from "pg";
import { normalizePgConnectionString } from "../db/client";
import { loadEnvFiles } from "./load-env";

const EXPECTED_TABLES: Record<string, string[]> = {
  profiles: [
    "id",
    "email",
    "name",
    "avatar_data_url",
    "role",
    "created_at",
    "updated_at",
  ],
  folders: [
    "id",
    "owner_id",
    "parent_id",
    "name",
    "deleted_at",
    "deleted_by",
    "created_at",
    "updated_at",
  ],
  documents: [
    "id",
    "owner_id",
    "folder_id",
    "title",
    "original_filename",
    "mime_type",
    "size_bytes",
    "sha256",
    "object_key",
    "deleted_at",
    "deleted_by",
    "created_at",
  ],
  shares: [
    "id",
    "document_id",
    "grantee_id",
    "permission",
    "granted_by",
    "created_at",
    "updated_at",
    "expires_at",
    "revoked_at",
    "revoked_by",
  ],
  audit_log: [
    "seq",
    "id",
    "actor_id",
    "actor_email",
    "action",
    "document_id",
    "share_id",
    "metadata",
    "prev_hash",
    "entry_hash",
    "created_at",
  ],
  session_seen: ["session_id", "user_id", "first_seen_at"],
  password_change_attempts: ["id", "user_id", "attempted_at"],
};

async function main() {
  loadEnvFiles();
  const rawUrl = process.env.DATABASE_URL || process.env.MIGRATION_DATABASE_URL;
  if (!rawUrl) {
    throw new Error("DATABASE_URL (or MIGRATION_DATABASE_URL) is required");
  }
  const url = normalizePgConnectionString(rawUrl);

  const pool = new Pool({
    connectionString: url,
    ssl: url.includes("localhost") ? undefined : { rejectUnauthorized: true },
  });

  try {
    const who = await pool.query<{ current_user: string }>(
      "SELECT current_user"
    );
    console.log("Connected as:", who.rows[0].current_user);

    const cols = await pool.query<{ table_name: string; column_name: string }>(
      `SELECT table_name, column_name
         FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = ANY($1::text[])`,
      [Object.keys(EXPECTED_TABLES)]
    );

    const actualByTable = new Map<string, Set<string>>();
    for (const row of cols.rows) {
      if (!actualByTable.has(row.table_name)) {
        actualByTable.set(row.table_name, new Set());
      }
      actualByTable.get(row.table_name)!.add(row.column_name);
    }

    let ok = true;
    for (const [table, expectedCols] of Object.entries(EXPECTED_TABLES)) {
      const actual = actualByTable.get(table);
      if (!actual) {
        console.error(`MISSING TABLE: ${table}`);
        ok = false;
        continue;
      }
      const missing = expectedCols.filter((c) => !actual.has(c));
      if (missing.length > 0) {
        console.error(`TABLE ${table} MISSING COLUMNS: ${missing.join(", ")}`);
        ok = false;
      } else {
        console.log(`OK table ${table} (${expectedCols.length} columns)`);
      }
    }

    const triggers = await pool.query<{ tgname: string }>(
      `SELECT tgname
         FROM pg_trigger
        WHERE tgrelid = 'public.audit_log'::regclass
          AND NOT tgisinternal`
    );
    console.log(
      "audit_log triggers:",
      triggers.rows.map((r) => r.tgname).join(", ") || "NONE"
    );

    if (!ok) {
      console.error("\nSchema mismatch detected! Run: npm run db:migrate");
      process.exitCode = 1;
    }
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("db:verify failed:", err);
  process.exit(1);
});
