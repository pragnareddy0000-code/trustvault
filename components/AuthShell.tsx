import type { ReactNode } from "react";
import Link from "next/link";
import { TrustVaultLogo } from "@/components/ui/TrustVaultLogo";

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#F5F5F5] px-4 py-12 sm:px-6">
      <div className="w-full max-w-[420px]">
        <div className="mb-6 flex justify-center">
          <Link
            href="/"
            aria-label="Back to TrustVault home"
            className="inline-flex items-center rounded-lg focus-visible:outline-offset-4"
          >
            <TrustVaultLogo variant="dark" size="lg" />
          </Link>
        </div>

        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-7 shadow-xs sm:p-8">
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[#111111]">
            {title}
          </h1>
          <p className="mt-1.5 text-[13px] leading-relaxed text-[#667085]">
            {subtitle}
          </p>

          <div className="mt-6">{children}</div>
        </div>

        {footer && (
          <div className="mt-5 text-center text-[13px] text-[#667085]">
            {footer}
          </div>
        )}
      </div>
    </main>
  );
}
