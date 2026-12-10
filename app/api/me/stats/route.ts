import { requireUser } from "@/lib/auth/current-user";
import { handleRouteError, jsonOk } from "@/lib/http/respond";
import { getAccountStats } from "@/lib/profile/service";

export async function GET() {
  try {
    const user = await requireUser();
    const stats = await getAccountStats(user.id);
    return jsonOk({ stats });
  } catch (err) {
    return handleRouteError(err);
  }
}
