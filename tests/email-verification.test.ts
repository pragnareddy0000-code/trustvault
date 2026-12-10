import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const authMocks = vi.hoisted(() => ({
  getSession: vi.fn(),
}));

vi.mock("@/lib/auth/server", () => ({
  auth: {
    getSession: authMocks.getSession,
  },
}));

const dnsMocks = vi.hoisted(() => ({
  resolveMx: vi.fn(),
  resolve4: vi.fn(),
  resolve6: vi.fn(),
}));

vi.mock("node:dns/promises", () => ({
  resolveMx: dnsMocks.resolveMx,
  resolve4: dnsMocks.resolve4,
  resolve6: dnsMocks.resolve6,
}));

import { POST as checkEmailRoute } from "@/app/api/check-email/route";
import { requireUser } from "@/lib/auth/current-user";
import { verifyGenuineEmail } from "@/lib/auth/verify-email-address";
import { ForbiddenError } from "@/lib/authz/errors";

describe("Genuine email address verification", () => {
  beforeEach(() => {
    dnsMocks.resolveMx.mockReset();
    dnsMocks.resolve4.mockReset();
    dnsMocks.resolve6.mockReset();
  });

  it("accepts a genuine domain with active MX records", async () => {
    dnsMocks.resolveMx.mockResolvedValue([
      { priority: 5, exchange: "gmail-smtp-in.l.google.com" },
    ]);

    const res = await verifyGenuineEmail("Alice.User@gmail.com");
    expect(res.genuine).toBe(true);
    expect(res.dnsVerified).toBe(true);
    expect(res.disposable).toBe(false);
    expect(res.mxHost).toBe("gmail-smtp-in.l.google.com");
  });

  it("rejects disposable and placeholder domains immediately without trusting them", async () => {
    const disposable = await verifyGenuineEmail("throwaway@mailinator.com");
    expect(disposable.genuine).toBe(false);
    expect(disposable.disposable).toBe(true);

    const placeholder = await verifyGenuineEmail("user@example.com");
    expect(placeholder.genuine).toBe(false);

    const invalidTld = await verifyGenuineEmail("user@fake.invalid");
    expect(invalidTld.genuine).toBe(false);
  });

  it("rejects malformed email syntax", async () => {
    expect((await verifyGenuineEmail("not-an-email")).genuine).toBe(false);
    expect((await verifyGenuineEmail("bad..dots@gmail.com")).genuine).toBe(
      false
    );
  });

  it("rejects domains with RFC 7505 null-MX records or non-existent domains (ENOTFOUND)", async () => {
    dnsMocks.resolveMx.mockResolvedValue([{ priority: 0, exchange: "." }]);
    const nullMx = await verifyGenuineEmail("nobody@nomail.org");
    expect(nullMx.genuine).toBe(false);
    expect(nullMx.reason).toContain("null MX");

    const notFoundErr = Object.assign(new Error("ENOTFOUND"), {
      code: "ENOTFOUND",
    });
    dnsMocks.resolveMx.mockRejectedValue(notFoundErr);
    dnsMocks.resolve4.mockRejectedValue(notFoundErr);
    dnsMocks.resolve6.mockRejectedValue(notFoundErr);

    const missingDomain = await verifyGenuineEmail(
      "user@nonexistent-fake-domain-xyz.com"
    );
    expect(missingDomain.genuine).toBe(false);
    expect(missingDomain.dnsVerified).toBe(true);
  });

  it("serves email verification results via POST /api/check-email", async () => {
    dnsMocks.resolveMx.mockResolvedValue([
      { priority: 10, exchange: "mx.zoho.com" },
    ]);

    const req = new NextRequest("http://localhost:3000/api/check-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "member@zoho.com" }),
    });
    const res = await checkEmailRoute(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.genuine).toBe(true);
    expect(body.mxHost).toBe("mx.zoho.com");
  });

  it("blocks unverified sessions in requireUser() with 403 ForbiddenError", async () => {
    authMocks.getSession.mockResolvedValue({
      data: {
        user: {
          id: "unverified-user-1",
          email: "fake-unverified@gmail.com",
          name: "Unverified",
          emailVerified: false,
        },
        session: { id: "sess-1" },
      },
    });

    await expect(requireUser()).rejects.toBeInstanceOf(ForbiddenError);
  });
});
