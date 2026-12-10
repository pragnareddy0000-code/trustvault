import type { NextRequest } from "next/server";
import { auth } from "@/lib/auth/server";
import { recordAuditEvent } from "@/lib/audit/record";
import { syncProfileAndAuditLogin } from "@/lib/auth/current-user";

type HandlerContext = { params: Promise<{ path: string[] }> };

async function auditAuthResponse(
  req: NextRequest,
  res: Response,
  pathSegments: string[]
) {
  const joined = pathSegments.join("/").toLowerCase();
  const isSignIn =
    req.method === "POST" &&
    (joined.includes("sign-in") || joined.includes("signin"));
  const isSignUp =
    req.method === "POST" &&
    (joined.includes("sign-up") || joined.includes("signup"));

  if (!isSignIn && !isSignUp) return;

  if (!res.ok) {
    if (isSignIn) {
      let attemptedEmail: string | null = null;
      try {
        const cloned = req.clone();
        const body = (await cloned.json()) as { email?: unknown };
        if (typeof body?.email === "string") {
          attemptedEmail = body.email.trim().toLowerCase();
        }
      } catch {
        // Ignore malformed bodies
      }
      await recordAuditEvent({
        actorId: null,
        actorEmail: attemptedEmail,
        action: "login_failed",
        metadata: { status: res.status, path: joined },
      }).catch(() => {});
    }
    return;
  }

  try {
    const clonedRes = res.clone();
    const payload = (await clonedRes.json()) as {
      user?: {
        id?: string;
        email?: string;
        name?: string | null;
        emailVerified?: boolean;
      };
      session?: { id?: string; token?: string };
      token?: string;
    };

    if (
      payload?.user?.id &&
      payload?.user?.email &&
      payload?.user?.emailVerified !== false
    ) {
      await syncProfileAndAuditLogin({
        id: payload.user.id,
        email: payload.user.email,
        name: payload.user.name ?? null,
        sessionId:
          payload.session?.id ?? payload.session?.token ?? payload.token ?? null,
        source: isSignUp ? "auth_api_signup" : "auth_api_signin",
      });
    }
  } catch {
    // Non-JSON or already-handled responses are synced on next requireUser()
  }
}

export async function GET(req: NextRequest, ctx: HandlerContext) {
  const handlers = auth.handler();
  return handlers.GET(req, ctx);
}

export async function POST(req: NextRequest, ctx: HandlerContext) {
  const { path = [] } = await ctx.params;
  const reqForAudit = req.clone() as NextRequest;
  const handlers = auth.handler();
  const res = await handlers.POST(req, ctx);
  await auditAuthResponse(reqForAudit, res, path);
  return res;
}

