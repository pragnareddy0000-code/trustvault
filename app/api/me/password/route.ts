import type { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/current-user";
import { handleRouteError, jsonOk } from "@/lib/http/respond";
import { changeUserPassword } from "@/lib/profile/service";

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser();
    const rawBody = (await req.json().catch(() => ({}))) as {
      currentPassword?: unknown;
      newPassword?: unknown;
      confirmPassword?: unknown;
    };

    const result = await changeUserPassword(user, {
      currentPassword: rawBody.currentPassword,
      newPassword: rawBody.newPassword,
      confirmPassword: rawBody.confirmPassword,
    });

    return jsonOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
