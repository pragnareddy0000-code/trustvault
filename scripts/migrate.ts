import fs from "node:fs";
import path from "node:path";
import { Pool } from "pg";
import { normalizePgConnectionString } from "../db/client";
import { loadEnvFiles } from "./load-env";

async function main() {
  loadEnvFiles();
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

  const migrationsDir = path.resolve(process.cwd(), "db/migrations");
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  try {
    for (const file of files) {
      const fullPath = path.join(migrationsDir, file);
      const sql = fs.readFileSync(fullPath, "utf8");
      console.log(`Applying migration ${file}...`);
      await pool.query(sql);
      console.log(`Applied ${file}`);
    }

    const counts = await pool.query<{
      profiles: string;
      documents: string;
      shares: string;
      audit_log: string;
    }>(
      `SELECT
        (SELECT count(*) FROM profiles)::text AS profiles,
        (SELECT count(*) FROM documents)::text AS documents,
        (SELECT count(*) FROM shares)::text AS shares,
        (SELECT count(*) FROM audit_log)::text AS audit_log`
    );
    console.log("Row counts after merge:", counts.rows[0]);
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
