import { requireUser } from "@/lib/auth/current-user";
import { handleRouteError, jsonOk } from "@/lib/http/respond";
import {
  listUserSessions,
  revokeAllOtherSessions,
} from "@/lib/profile/service";

export async function GET() {
  try {
    const user = await requireUser();
    const sessions = await listUserSessions(user.sessionId);
    return jsonOk({ sessions });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE() {
  try {
    const user = await requireUser();
    const result = await revokeAllOtherSessions(user);
    return jsonOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
