import type { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/current-user";
import { handleRouteError, jsonOk } from "@/lib/http/respond";
import {
  getLastLoginBeforeCurrent,
  updateUserName,
} from "@/lib/profile/service";

export async function GET() {
  try {
    const user = await requireUser();
    const lastLoginAt = await getLastLoginBeforeCurrent(user.id);
    return jsonOk({
      profile: {
        name: user.name,
        email: user.email,
        role: user.role,
        avatarUrl: user.avatarUrl ?? null,
        lastLoginAt,
      },
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireUser();
    const rawBody = (await req.json().catch(() => ({}))) as {
      name?: unknown;
    };

    // Only `name` is ever accepted; role, email, userId, or id are ignored.
    const updated = await updateUserName(user, rawBody?.name);
    return jsonOk({
      profile: {
        name: updated.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
