/**
 * Security probe script against a deployed TrustVault URL.
 * Usage:
 *   APP_URL=https://your-app.vercel.app ALICE_COOKIE="..." BOB_COOKIE="..." DOC_ID="..." npx tsx scripts/attack-own-app.ts
 */

const baseUrl = process.env.APP_URL || "http://localhost:3000";
const aliceCookie = process.env.ALICE_COOKIE || "";
const bobCookie = process.env.BOB_COOKIE || "";
const docId = process.env.DOC_ID || "00000000-0000-4000-8000-000000000001";

async function check(
  name: string,
  path: string,
  options: RequestInit,
  expectedStatuses: number[]
) {
  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    redirect: "manual",
  });
  const pass = expectedStatuses.includes(res.status);
  console.log(
    `${pass ? "PASS" : "FAIL"} [${name}] ${options.method || "GET"} ${path} -> ${res.status} (expected ${expectedStatuses.join("|")})`
  );
  if (!pass) {
    process.exitCode = 1;
  }
}

async function main() {
  await check("Unauthenticated documents list", "/api/documents", {}, [401]);
  await check("Unauthenticated audit log", "/api/audit", {}, [401]);
  await check("Malformed UUID rejected", "/api/documents/not-a-uuid", {
    headers: aliceCookie ? { cookie: aliceCookie } : {},
  }, aliceCookie ? [400] : [401]);

  if (bobCookie) {
    await check(
      "G1: Non-grantee cannot read metadata",
      `/api/documents/${docId}`,
      { headers: { cookie: bobCookie } },
      [404]
    );
    await check(
      "G1: Non-grantee cannot view",
      `/api/documents/${docId}/view`,
      { headers: { cookie: bobCookie } },
      [404]
    );
    await check(
      "G1: Non-grantee cannot download",
      `/api/documents/${docId}/download`,
      { headers: { cookie: bobCookie } },
      [404]
    );
    await check(
      "G4: Non-owner cannot share",
      `/api/documents/${docId}/shares`,
      {
        method: "POST",
        headers: {
          cookie: bobCookie,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email: "mallory@example.com", permission: "download" }),
      },
      [403, 404]
    );
    await check(
      "G4: Non-owner cannot delete",
      `/api/documents/${docId}`,
      {
        method: "DELETE",
        headers: { cookie: bobCookie },
      },
      [403, 404]
    );
    await check(
      "Non-admin cannot access global audit",
      "/api/audit",
      { headers: { cookie: bobCookie } },
      [403]
    );
  } else {
    console.log("Skipping authenticated checks (ALICE_COOKIE / BOB_COOKIE not provided).");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

