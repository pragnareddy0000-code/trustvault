import { requireUser } from "@/lib/auth/current-user";
import {
  getAccountStats,
  getLastLoginBeforeCurrent,
  getMyRecentActivity,
  listUserSessions,
  type SafeSessionItem,
} from "@/lib/profile/service";
import { ProfileClient } from "./ProfileClient";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const user = await requireUser();

  const [stats, activity, lastLoginAt] = await Promise.all([
    getAccountStats(user.id),
    getMyRecentActivity(user, 10),
    getLastLoginBeforeCurrent(user.id),
  ]);

  let sessions: SafeSessionItem[] = [];
  let sessionsError: string | null = null;
  try {
    sessions = await listUserSessions(user.sessionId);
  } catch (err) {
    sessionsError =
      err instanceof Error ? err.message : "Could not load active sessions.";
  }

  return (
    <ProfileClient
      initialName={user.name ?? ""}
      email={user.email}
      role={user.role}
      lastLoginAt={lastLoginAt}
      initialStats={stats}
      initialActivity={activity}
      initialSessions={sessions}
      sessionsError={sessionsError}
    />
  );
}
