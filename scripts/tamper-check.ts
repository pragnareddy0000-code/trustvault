import { Pool } from "pg";
import { normalizePgConnectionString } from "../db/client";
import { verifyAuditChain } from "../lib/audit/verify";
import { loadEnvFiles } from "./load-env";

async function main() {
  loadEnvFiles();
  const rawRuntimeUrl = process.env.DATABASE_URL;
  const migrationUrl = process.env.MIGRATION_DATABASE_URL;

  if (!rawRuntimeUrl) {
    throw new Error("DATABASE_URL is required in .env.local");
  }
  const runtimeUrl = normalizePgConnectionString(rawRuntimeUrl);

  console.log("1. Verifying current audit hash chain...");
  const before = await verifyAuditChain();
  console.log("Chain check:", before);

  const pool = new Pool({
    connectionString: runtimeUrl,
    ssl: runtimeUrl.includes("localhost")
      ? undefined
      : { rejectUnauthorized: true },
  });

  try {
    console.log("2. Attempting disallowed UPDATE on audit_log...");
    try {
      await pool.query("UPDATE audit_log SET action = 'delete' WHERE seq = 1");
      console.error("FAIL: UPDATE unexpectedly succeeded!");
      process.exitCode = 1;
    } catch (err) {
      console.log("PASS: UPDATE blocked:", (err as Error).message);
    }

    console.log("3. Attempting disallowed DELETE on audit_log...");
    try {
      await pool.query("DELETE FROM audit_log WHERE seq = 1");
      console.error("FAIL: DELETE unexpectedly succeeded!");
      process.exitCode = 1;
    } catch (err) {
      console.log("PASS: DELETE blocked:", (err as Error).message);
    }

    console.log("4. Attempting disallowed TRUNCATE on audit_log...");
    try {
      await pool.query("TRUNCATE audit_log");
      console.error("FAIL: TRUNCATE unexpectedly succeeded!");
      process.exitCode = 1;
    } catch (err) {
      console.log("PASS: TRUNCATE blocked:", (err as Error).message);
    }
  } finally {
    await pool.end();
  }

  if (migrationUrl) {
    console.log(
      "Note: MIGRATION_DATABASE_URL is set. Triggers still block UPDATE/DELETE even for the table owner unless disabled."
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
