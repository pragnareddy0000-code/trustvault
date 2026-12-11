import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { profiles } from "@/db/schema";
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

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;

  const [stats, activity, lastLoginAt, profileRow] = await Promise.all([
    getAccountStats(user.id),
    getMyRecentActivity(user, 10),
    getLastLoginBeforeCurrent(user.id),
    db
      .select({ createdAt: profiles.createdAt })
      .from(profiles)
      .where(eq(profiles.id, user.id))
      .limit(1)
      .then((rows) => rows[0] ?? null),
  ]);

  let sessions: SafeSessionItem[] = [];
  let sessionsError: string | null = null;
  try {
    sessions = await listUserSessions(user.sessionId);
  } catch (err) {
    sessionsError =
      err instanceof Error ? err.message : "Could not load active sessions.";
  }

  const initialTab =
    params.tab === "password" || params.tab === "sessions"
      ? params.tab
      : "account";

  return (
    <ProfileClient
      userId={user.id}
      initialName={user.name ?? ""}
      email={user.email}
      role={user.role}
      accountCreatedAt={
        profileRow?.createdAt ? profileRow.createdAt.toISOString() : null
      }
      lastLoginAt={lastLoginAt}
      initialStats={stats}
      initialActivity={activity}
      initialSessions={sessions}
      sessionsError={sessionsError}
      initialTab={initialTab}
    />
  );
}
