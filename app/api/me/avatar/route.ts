import type { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/current-user";
import { handleRouteError, jsonOk } from "@/lib/http/respond";
import {
  getUserAvatar,
  removeUserAvatarDb,
  updateUserAvatar,
} from "@/lib/profile/service";

export async function GET() {
  try {
    const user = await requireUser();
    const avatarUrl =
      user.avatarUrl !== undefined
        ? user.avatarUrl
        : await getUserAvatar(user.id);
    return jsonOk({ avatarUrl });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const user = await requireUser();
    const body = (await req.json().catch(() => ({}))) as {
      avatarDataUrl?: unknown;
    };
    // Only `avatarDataUrl` is accepted; any userId/email/role fields are ignored.
    const result = await updateUserAvatar(user.id, body?.avatarDataUrl);
    return jsonOk({ avatarUrl: result.avatarUrl });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE() {
  try {
    const user = await requireUser();
    const result = await removeUserAvatarDb(user.id);
    return jsonOk({ avatarUrl: result.avatarUrl });
  } catch (err) {
    return handleRouteError(err);
  }
}
