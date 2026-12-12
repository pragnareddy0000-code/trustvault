import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { recordAuditEvent } from "@/lib/audit/record";
import { requireUser } from "@/lib/auth/current-user";
import { auth } from "@/lib/auth/server";
import { ForbiddenError } from "@/lib/authz/errors";

export const dynamic = "force-dynamic";

async function signOutAction(): Promise<{ error?: string } | void> {
  "use server";
  try {
    const user = await requireUser();
    await recordAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      action: "logout",
      metadata: {
        ...(user.sessionId ? { sessionId: user.sessionId } : {}),
        source: "dashboard_signout",
      },
    });
  } catch (err) {
    console.error("[TrustVault] Failed to record logout audit event:", err);
  }

  try {
    await auth.signOut();
  } catch (err) {
    console.error("[TrustVault] Sign out failed:", err);
    return { error: "Could not sign out. Please try again." };
  }

  redirect("/auth/sign-in");
}

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let user;
  try {
    user = await requireUser();
  } catch (err) {
    if (err instanceof ForbiddenError) {
      redirect("/auth/verify-email");
    }
    redirect("/auth/sign-in");
  }

  return (
    <AppShell
      userId={user.id}
      userName={user.name}
      userEmail={user.email}
      userRole={user.role}
      initialAvatarUrl={user.avatarUrl ?? null}
      signOutAction={signOutAction}
    >
      {children}
    </AppShell>
  );
}
