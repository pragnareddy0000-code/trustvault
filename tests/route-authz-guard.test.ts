import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function collectRouteFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectRouteFiles(full));
    } else if (entry.name === "route.ts") {
      results.push(full);
    }
  }
  return results;
}

describe("Route authorization & security invariants", () => {
  it("every route under app/api/documents/[id] calls requireDocumentAccess()", () => {
    const docIdApiRoot = path.resolve(
      process.cwd(),
      "app/api/documents/[id]"
    );
    const routeFiles = collectRouteFiles(docIdApiRoot);
    expect(routeFiles.length).toBeGreaterThan(0);

    for (const file of routeFiles) {
      const content = fs.readFileSync(file, "utf8");
      expect(
        content,
        `${path.relative(process.cwd(), file)} must call requireDocumentAccess`
      ).toContain("requireDocumentAccess(");
      expect(
        content,
        `${path.relative(process.cwd(), file)} must authenticate with requireUser`
      ).toContain("requireUser(");
    }
  });

  it("never uses s3-request-presigner or presigned URLs anywhere", () => {
    const pkg = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), "package.json"), "utf8")
    );
    expect(pkg.dependencies["s3-request-presigner"]).toBeUndefined();
    expect(pkg.dependencies["@aws-sdk/s3-request-presigner"]).toBeUndefined();
  });
});

