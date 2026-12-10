import Link from "next/link";
import { redirect } from "next/navigation";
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
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-6 py-16">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-10 shadow-2xl">
        <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl">
          TrustVault
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-300">
          Store and share confidential documents with verified users using exact
          view, view-once, download, and timed-expiry permissions. Access is
          enforced live on every request with instant revocation and a
          tamper-evident audit log.
        </p>

        <div className="mt-8 flex flex-wrap gap-4">
          <Link
            href="/auth/sign-in"
            className="rounded-lg bg-sky-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-sky-400"
          >
            Sign in
          </Link>
          <Link
            href="/auth/sign-up"
            className="rounded-lg border border-slate-700 bg-slate-800/80 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700"
          >
            Create account
          </Link>
        </div>
      </div>
    </main>
  );
}

