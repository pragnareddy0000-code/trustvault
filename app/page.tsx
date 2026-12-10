import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { auth } from "@/lib/auth/server";

export default async function HomePage() {
  try {
    const result = await auth.getSession();
    const data = (
      result as {
        data?: { user?: { id?: string; emailVerified?: boolean } } | null;
      }
    )?.data;
    if (data?.user?.id && data.user.emailVerified !== false) {
      redirect("/dashboard");
    }
  } catch {
    // Auth env vars may not be configured yet during initial setup
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center px-6 py-16">
      <div className="dash-panel p-10">
        <div className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent-teal)]">
          <ShieldCheck size={18} strokeWidth={1.75} aria-hidden="true" />
          <span>TrustVault</span>
        </div>
        <h1 className="mt-3 text-4xl font-bold tracking-tight text-[var(--text-primary)] sm:text-5xl">
          Confidential vault &amp; audit log
        </h1>
        <p className="mt-4 max-w-xl text-sm leading-relaxed text-[var(--text-secondary)]">
          Store and share confidential documents with verified users using exact
          view, view-once, download, and timed-expiry permissions. Access is
          enforced live on every request with a tamper-evident audit log.
        </p>

        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/auth/sign-in" className="dash-pill-teal px-5 py-2.5">
            Sign in
          </Link>
          <Link href="/auth/sign-up" className="dash-pill px-5 py-2.5">
            Create account
          </Link>
        </div>
      </div>
    </main>
  );
}
