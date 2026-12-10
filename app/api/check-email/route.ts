import type { NextRequest } from "next/server";
import { verifyGenuineEmail } from "@/lib/auth/verify-email-address";
import { handleRouteError, jsonOk } from "@/lib/http/respond";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as { email?: unknown };
    const email = typeof body.email === "string" ? body.email : "";
    const result = await verifyGenuineEmail(email);
    return jsonOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
