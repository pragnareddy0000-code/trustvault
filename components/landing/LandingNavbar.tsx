"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Menu, X } from "lucide-react";
import { TrustVaultLogo } from "@/components/ui/TrustVaultLogo";

const NAV_LINKS = [
  { href: "#home", label: "Home" },
  { href: "#features", label: "Features" },
  { href: "#how-it-works", label: "How It Works" },
  { href: "#security", label: "Security" },
];

export function LandingNavbar({
  isAuthenticated,
}: {
  isAuthenticated: boolean;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const vaultHref = isAuthenticated ? "/dashboard" : "/auth/sign-in";

  return (
    <header className="relative z-30 mx-auto w-full max-w-[88rem] px-4 pt-4 sm:px-6 lg:px-8">
      <div className="flex h-16 items-center justify-between gap-4">
        <Link
          href="/"
          aria-label="TrustVault home"
          className="inline-flex items-center rounded-lg focus-visible:outline-offset-4"
        >
          <TrustVaultLogo variant="dark" size="md" />
        </Link>

        <nav
          aria-label="Primary landing navigation"
          className="hidden items-center gap-8 md:flex"
        >
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="text-[14px] font-medium text-[#667085] transition-colors duration-150 hover:text-[#111111]"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          <Link
            href="/auth/sign-in"
            className="inline-flex h-10 items-center justify-center rounded-full px-4 text-[14px] font-medium text-[#111111] transition-colors duration-150 hover:bg-[#E5E7EB]/60"
          >
            Sign In
          </Link>
          <Link
            href={vaultHref}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-[#111111] px-5 text-[14px] font-medium text-white transition-colors duration-150 hover:bg-[#292929]"
          >
            <span>Open Vault</span>
            <ArrowRight size={15} strokeWidth={2} aria-hidden="true" />
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={mobileOpen}
          className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#E5E7EB] bg-white text-[#111111] transition hover:bg-[#F9FAFB] md:hidden"
        >
          {mobileOpen ? (
            <X size={18} strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Menu size={18} strokeWidth={1.75} aria-hidden="true" />
          )}
        </button>
      </div>

      {mobileOpen && (
        <div className="mt-2 rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-lg md:hidden">
          <nav aria-label="Mobile landing navigation" className="flex flex-col gap-1">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-xl px-3 py-2.5 text-[14px] font-medium text-[#111111] transition hover:bg-[#ECEAF2] hover:text-[#2B2644]"
              >
                {link.label}
              </a>
            ))}
          </nav>
          <div className="mt-3 flex flex-col gap-2 border-t border-[#E5E7EB] pt-3">
            <Link
              href="/auth/sign-in"
              onClick={() => setMobileOpen(false)}
              className="inline-flex h-10 items-center justify-center rounded-full border border-[#E5E7EB] bg-white px-4 text-[14px] font-medium text-[#111111]"
            >
              Sign In
            </Link>
            <Link
              href={vaultHref}
              onClick={() => setMobileOpen(false)}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-[#111111] px-4 text-[14px] font-medium text-white"
            >
              <span>Open Vault</span>
              <ArrowRight size={15} strokeWidth={2} aria-hidden="true" />
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
