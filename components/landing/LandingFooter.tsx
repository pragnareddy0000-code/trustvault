import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { TrustVaultLogo } from "@/components/ui/TrustVaultLogo";

export function LandingFooter({
  isAuthenticated,
}: {
  isAuthenticated: boolean;
}) {
  const vaultHref = isAuthenticated ? "/dashboard" : "/auth/sign-in";

  return (
    <div className="mx-auto w-full max-w-[88rem] px-4 pb-12 sm:px-6 lg:px-8">
      {/* Final dark-purple CTA */}
      <section className="rounded-[24px] bg-[#2B2644] px-6 py-14 text-center text-white sm:px-12 sm:py-16">
        <h2 className="mx-auto max-w-2xl text-[32px] leading-[1.1] font-semibold tracking-[-0.03em] sm:text-[46px]">
          Take control of your digital documents.
        </h2>
        <p className="mx-auto mt-4 max-w-md text-[16px] text-white/75">
          Everything important, organized in one place.
        </p>
        <div className="mt-8 flex justify-center">
          <Link
            href={vaultHref}
            className="inline-flex h-12 items-center gap-3 rounded-full bg-white pr-2.5 pl-6 text-[15px] font-semibold text-[#111111] transition-colors duration-150 hover:bg-[#ECEAF2]"
          >
            <span>Open TrustVault</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#111111] text-white">
              <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
            </span>
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-12 border-t border-[#E5E7EB] pt-10">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <TrustVaultLogo variant="dark" size="md" />
            <p className="mt-3 max-w-sm text-[13px] leading-relaxed text-[#667085]">
              Secure document storage, controlled per-recipient sharing, and
              tamper-evident activity monitoring in one workspace.
            </p>
          </div>

          <div className="lg:col-span-2">
            <h3 className="text-[12px] font-semibold tracking-wide text-[#111111] uppercase">
              Product
            </h3>
            <ul className="mt-3 space-y-2.5 text-[13px] text-[#667085]">
              <li>
                <a href="#home" className="transition hover:text-[#111111]">
                  Home
                </a>
              </li>
              <li>
                <a href="#features" className="transition hover:text-[#111111]">
                  Features
                </a>
              </li>
              <li>
                <a
                  href="#how-it-works"
                  className="transition hover:text-[#111111]"
                >
                  How It Works
                </a>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-2">
            <h3 className="text-[12px] font-semibold tracking-wide text-[#111111] uppercase">
              Security
            </h3>
            <ul className="mt-3 space-y-2.5 text-[13px] text-[#667085]">
              <li>
                <a href="#security" className="transition hover:text-[#111111]">
                  Access Control
                </a>
              </li>
              <li>
                <Link
                  href="/dashboard/audit"
                  className="transition hover:text-[#111111]"
                >
                  Audit Logs
                </Link>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-3">
            <h3 className="text-[12px] font-semibold tracking-wide text-[#111111] uppercase">
              Account
            </h3>
            <ul className="mt-3 space-y-2.5 text-[13px] text-[#667085]">
              <li>
                <Link
                  href="/auth/sign-in"
                  className="transition hover:text-[#111111]"
                >
                  Sign In
                </Link>
              </li>
              <li>
                <Link
                  href="/auth/sign-up"
                  className="transition hover:text-[#111111]"
                >
                  Create Account
                </Link>
              </li>
              <li>
                <Link
                  href={vaultHref}
                  className="transition hover:text-[#111111]"
                >
                  Open Vault
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-[#E5E7EB] pt-6 text-[12px] text-[#98A2B3]">
          <p>© {new Date().getFullYear()} TrustVault. All rights reserved.</p>
          <p>Secure Document Management Platform</p>
        </div>
      </footer>
    </div>
  );
}
