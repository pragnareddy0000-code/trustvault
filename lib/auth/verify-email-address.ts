import { resolve4, resolve6, resolveMx } from "node:dns/promises";
import { z } from "zod";

const emailFormatSchema = z.string().trim().email();

const DISPOSABLE_DOMAINS = new Set([
  "10minutemail.com",
  "10minutemail.net",
  "dispostable.com",
  "fakeinbox.com",
  "getnada.com",
  "guerrillamail.com",
  "guerrillamail.info",
  "guerrillamail.net",
  "maildrop.cc",
  "mailinator.com",
  "mailnesia.com",
  "mintemail.com",
  "mohmal.com",
  "sharklasers.com",
  "temp-mail.io",
  "temp-mail.org",
  "tempmail.com",
  "tempmail.net",
  "throwawaymail.com",
  "trashmail.com",
  "yopmail.com",
  "yopmail.fr",
  "yopmail.net",
]);

const RESERVED_OR_PLACEHOLDER_DOMAINS = new Set([
  "example.com",
  "example.org",
  "example.net",
  "test.com",
  "invalid",
  "localhost",
]);

export interface EmailGenuinenessResult {
  email: string;
  genuine: boolean;
  dnsVerified: boolean;
  disposable: boolean;
  mxHost: string | null;
  reason: string;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      const err = new Error("DNS lookup timed out") as Error & { code?: string };
      err.code = "ETIMEOUT";
      reject(err);
    }, ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function isDnsNotFoundError(err: unknown): boolean {
  const code = (err as { code?: string } | null)?.code;
  return (
    code === "ENOTFOUND" ||
    code === "ENODATA" ||
    code === "NXDOMAIN" ||
    code === "ESERVFAIL" ||
    code === "EREFUSED"
  );
}

function isDnsTransientError(err: unknown): boolean {
  const code = (err as { code?: string } | null)?.code;
  return code === "ETIMEOUT" || code === "EAI_AGAIN" || code === "ECONNREFUSED";
}

async function lookupMxViaDoh(domain: string): Promise<
  | { status: "found"; mxHost: string }
  | { status: "null_mx" }
  | { status: "nxdomain" }
  | { status: "unavailable" }
> {
  try {
    const res = await fetch(
      `https://dns.google/resolve?name=${encodeURIComponent(domain)}&type=MX`,
      { signal: AbortSignal.timeout(3000), cache: "no-store" }
    );
    if (!res.ok) return { status: "unavailable" };
    const data = (await res.json()) as {
      Status?: number;
      Answer?: Array<{ type?: number; data?: string }>;
    };
    if (data.Status === 3) {
      return { status: "nxdomain" };
    }
    const answers = (data.Answer ?? []).filter((a) => a.type === 15 && a.data);
    if (answers.length > 0) {
      const parsed = answers
        .map((a) => {
          const parts = String(a.data).trim().split(/\s+/);
          const priority = Number(parts[0] ?? 10);
          const exchange = (parts[1] ?? "").replace(/\.$/, "");
          return { priority, exchange };
        })
        .sort((a, b) => a.priority - b.priority);

      if (
        parsed.length === 1 &&
        (parsed[0].exchange === "" || parsed[0].exchange === ".")
      ) {
        return { status: "null_mx" };
      }

      const valid = parsed.find((r) => r.exchange && r.exchange !== ".");
      if (valid) {
        return { status: "found", mxHost: valid.exchange };
      }
    }
    return { status: "unavailable" };
  } catch {
    return { status: "unavailable" };
  }
}

/**
 * Verifies whether an email address appears genuine:
 * 1. Valid RFC email syntax and valid domain with TLD.
 * 2. Not a known disposable/throwaway or placeholder domain.
 * 3. Live DNS MX lookup (with A/AAAA fallback per RFC 5321 and RFC 7505 null-MX rejection).
 */
export async function verifyGenuineEmail(
  rawEmail: string
): Promise<EmailGenuinenessResult> {
  const normalized = rawEmail.trim().toLowerCase();
  const parsed = emailFormatSchema.safeParse(normalized);

  if (!parsed.success) {
    return {
      email: normalized,
      genuine: false,
      dnsVerified: false,
      disposable: false,
      mxHost: null,
      reason: "Invalid email format.",
    };
  }

  const atIdx = normalized.lastIndexOf("@");
  const localPart = normalized.slice(0, atIdx);
  const domain = normalized.slice(atIdx + 1);

  if (
    !localPart ||
    localPart.startsWith(".") ||
    localPart.endsWith(".") ||
    localPart.includes("..") ||
    !domain.includes(".") ||
    domain.startsWith(".") ||
    domain.endsWith(".")
  ) {
    return {
      email: normalized,
      genuine: false,
      dnsVerified: false,
      disposable: false,
      mxHost: null,
      reason: "Email address syntax or domain is invalid.",
    };
  }

  if (DISPOSABLE_DOMAINS.has(domain)) {
    return {
      email: normalized,
      genuine: false,
      dnsVerified: false,
      disposable: true,
      mxHost: null,
      reason: `Disposable email provider (${domain}) is not allowed. Please use a genuine email address.`,
    };
  }

  if (
    RESERVED_OR_PLACEHOLDER_DOMAINS.has(domain) ||
    domain.endsWith(".invalid") ||
    domain.endsWith(".local") ||
    domain.endsWith(".localhost")
  ) {
    return {
      email: normalized,
      genuine: false,
      dnsVerified: false,
      disposable: false,
      mxHost: null,
      reason: `Domain "${domain}" is a placeholder/local domain and cannot receive email.`,
    };
  }

  try {
    const mxRecords = await withTimeout(resolveMx(domain), 4000);
    // RFC 7505: a single MX record with exchange "" or "." explicitly rejects email
    if (
      mxRecords.length === 1 &&
      (mxRecords[0].exchange === "" || mxRecords[0].exchange === ".")
    ) {
      return {
        email: normalized,
        genuine: false,
        dnsVerified: true,
        disposable: false,
        mxHost: null,
        reason: `Domain "${domain}" does not accept email (null MX record).`,
      };
    }

    const validMx = mxRecords
      .filter((r) => r.exchange && r.exchange !== ".")
      .sort((a, b) => a.priority - b.priority);

    if (validMx.length > 0) {
      return {
        email: normalized,
        genuine: true,
        dnsVerified: true,
        disposable: false,
        mxHost: validMx[0].exchange,
        reason: `Genuine email domain verified (mail server: ${validMx[0].exchange}).`,
      };
    }
  } catch (err) {
    if (isDnsTransientError(err)) {
      const doh = await lookupMxViaDoh(domain);
      if (doh.status === "found") {
        return {
          email: normalized,
          genuine: true,
          dnsVerified: true,
          disposable: false,
          mxHost: doh.mxHost,
          reason: `Genuine email domain verified (mail server: ${doh.mxHost}).`,
        };
      }
      if (doh.status === "null_mx") {
        return {
          email: normalized,
          genuine: false,
          dnsVerified: true,
          disposable: false,
          mxHost: null,
          reason: `Domain "${domain}" does not accept email (null MX record).`,
        };
      }
      if (doh.status === "nxdomain") {
        return {
          email: normalized,
          genuine: false,
          dnsVerified: true,
          disposable: false,
          mxHost: null,
          reason: `Domain "${domain}" does not exist or has no mail servers (not a genuine email domain).`,
        };
      }
      return {
        email: normalized,
        genuine: true,
        dnsVerified: false,
        disposable: false,
        mxHost: null,
        reason: "Email format is valid, but DNS verification timed out.",
      };
    }
    if (!isDnsNotFoundError(err)) {
      return {
        email: normalized,
        genuine: true,
        dnsVerified: false,
        disposable: false,
        mxHost: null,
        reason: "Email format is valid; DNS check could not complete.",
      };
    }
  }

  // RFC 5321 fallback: domain with no MX record may still have A/AAAA records
  try {
    const v4 = await withTimeout(resolve4(domain), 3000).catch(() => []);
    if (v4.length > 0) {
      return {
        email: normalized,
        genuine: true,
        dnsVerified: true,
        disposable: false,
        mxHost: domain,
        reason: `Domain "${domain}" exists, though no dedicated MX mail server was found.`,
      };
    }
    const v6 = await withTimeout(resolve6(domain), 3000).catch(() => []);
    if (v6.length > 0) {
      return {
        email: normalized,
        genuine: true,
        dnsVerified: true,
        disposable: false,
        mxHost: domain,
        reason: `Domain "${domain}" exists, though no dedicated MX mail server was found.`,
      };
    }
  } catch {
    // Fall through to domain-not-found rejection
  }

  return {
    email: normalized,
    genuine: false,
    dnsVerified: true,
    disposable: false,
    mxHost: null,
    reason: `Domain "${domain}" does not exist or has no mail servers (not a genuine email domain).`,
  };
}
