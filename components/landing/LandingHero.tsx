import Image from "next/image";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Folder,
  ShieldCheck,
} from "lucide-react";

export function LandingHero({
  isAuthenticated,
}: {
  isAuthenticated: boolean;
}) {
  const vaultHref = isAuthenticated ? "/dashboard" : "/auth/sign-in";

  return (
    <section
      id="home"
      className="mx-auto w-full max-w-[88rem] px-4 pt-2 pb-10 sm:px-6 lg:px-8"
    >
      <div className="relative overflow-hidden rounded-[24px] border border-[#E5E7EB] bg-[#F4F2FA] px-6 py-10 sm:px-10 sm:py-14 lg:flex lg:min-h-[620px] lg:flex-col lg:justify-between lg:px-14 lg:py-16">
        {/* Background vault artwork matching the provided hero design */}
        <Image
          src="/images/hero-vault-bg.jpg"
          alt=""
          fill
          priority
          sizes="(max-width: 1408px) 100vw, 1408px"
          aria-hidden="true"
          className="pointer-events-none object-cover object-[78%_center] select-none lg:object-right"
        />

        {/* Soft readability scrim on smaller viewports where text overlaps artwork */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#F6F4FB]/92 via-[#F6F4FB]/72 to-transparent lg:hidden"
        />

        <div className="relative z-10 max-w-xl pt-2 lg:pt-8">
          <p className="inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.11em] text-[#4E4869] uppercase sm:text-[12px]">
            <ShieldCheck
              size={14}
              strokeWidth={1.9}
              className="shrink-0 text-[#4E4869]"
              aria-hidden="true"
            />
            <span>Your digital security, simplified</span>
          </p>

          <h1 className="mt-5 text-[42px] leading-[1.03] font-semibold tracking-[-0.035em] text-[#111111] sm:text-[56px] lg:text-[68px]">
            Your documents.
            <br />
            Your control.
          </h1>

          <p className="mt-5 max-w-[440px] text-[15px] leading-[1.55] text-[#5C6070] sm:text-[16px]">
            Organize important files and review your document activity, all from
            one workspace.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href={vaultHref}
              className="inline-flex h-12 items-center gap-3 rounded-full bg-[#111111] pr-2.5 pl-6 text-[14px] font-medium text-white transition-colors duration-150 hover:bg-[#292929]"
            >
              <span>Open Your Vault</span>
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#111111]">
                <ArrowRight size={15} strokeWidth={2} aria-hidden="true" />
              </span>
            </Link>

            <a
              href="#features"
              className="inline-flex h-12 items-center justify-center rounded-full border border-[#111111]/45 bg-white/30 px-6 text-[14px] font-medium text-[#111111] backdrop-blur-[2px] transition-colors duration-150 hover:bg-white/65"
            >
              Explore Features
            </a>
          </div>
        </div>

        <div className="relative z-10 mt-12 flex flex-wrap items-center gap-x-7 gap-y-3 border-t border-[#111111]/10 pt-5 text-[13px] font-medium text-[#4A4E5A] lg:mt-16">
          <span className="inline-flex items-center gap-2">
            <Folder
              size={15}
              strokeWidth={1.75}
              className="text-[#4E4869]"
              aria-hidden="true"
            />
            <span>Document organization</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <Activity
              size={15}
              strokeWidth={1.75}
              className="text-[#4E4869]"
              aria-hidden="true"
            />
            <span>Activity monitoring</span>
          </span>
        </div>
      </div>
    </section>
  );
}
