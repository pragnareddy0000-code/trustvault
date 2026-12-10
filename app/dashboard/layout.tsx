import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { requireUser } from "@/lib/auth/current-user";
import { auth } from "@/lib/auth/server";
import { ForbiddenError } from "@/lib/authz/errors";

async function signOutAction() {
  "use server";
  await auth.signOut();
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
      userName={user.name}
      userEmail={user.email}
      userRole={user.role}
      signOutAction={signOutAction}
    >
      {children}
    </AppShell>
  );
}
