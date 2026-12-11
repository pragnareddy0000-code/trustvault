import Link from "next/link";
import {
  Activity,
  ArrowRight,
  FileText,
  Lock,
  Share2,
  ShieldCheck,
} from "lucide-react";

function VaultVisualArtwork() {
  return (
    <div
      aria-hidden="true"
      className="relative mx-auto flex w-full max-w-[460px] items-center justify-center py-4 lg:py-0"
    >
      {/* Subtle geometric studio rings */}
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="h-[340px] w-[340px] rounded-full border border-[#2B2644]/10 bg-white/30 backdrop-blur-[2px] sm:h-[380px] sm:w-[380px]" />
      </div>
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="h-[250px] w-[250px] rounded-full border border-dashed border-[#2B2644]/15 sm:h-[280px] sm:w-[280px]" />
      </div>

      {/* Layered 3D-inspired metallic & lavender vault stack */}
      <div className="relative z-10 w-full max-w-[380px]">
        {/* Back document layer */}
        <div className="ml-auto w-[86%] translate-y-3 rounded-2xl border border-[#D1D5DB]/80 bg-gradient-to-br from-white to-[#F3F4F6] p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[#667085]">
              SHA-256 Verified Object
            </span>
            <span className="h-2 w-12 rounded-full bg-[#E5E7EB]" />
          </div>
        </div>

        {/* Main vault chamber card */}
        <div className="relative -mt-2 rounded-[22px] border border-[#2B2644]/15 bg-gradient-to-br from-[#FFFFFF] via-[#F9F9FC] to-[#ECEAF2] p-6 shadow-[0_24px_48px_-16px_rgba(43,38,68,0.18)]">
          <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#2B2644] text-white shadow-sm">
                <ShieldCheck size={20} strokeWidth={1.75} />
              </div>
              <div>
                <div className="text-[13px] font-semibold text-[#111111]">
                  Private Vault Chamber
                </div>
                <div className="text-[11px] text-[#667085]">
                  Server-enforced access control
                </div>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#BBF7D0] bg-[#F0FDF4] px-2.5 py-0.5 text-[11px] font-medium text-[#15803D]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#15803D]" />
              Protected
            </span>
          </div>

          {/* Document layers inside vault */}
          <div className="mt-4 space-y-2.5">
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 shadow-2xs">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FEF2F2] text-[#DC2626]">
                  <FileText size={15} strokeWidth={1.75} />
                </span>
                <div className="min-w-0">
                  <div className="truncate text-[12px] font-semibold text-[#111111]">
                    Board_Resolution_Q4.pdf
                  </div>
                  <div className="text-[11px] text-[#98A2B3]">
                    Private · 1.8 MB
                  </div>
                </div>
              </div>
              <span className="shrink-0 rounded-full bg-[#ECEAF2] px-2 py-0.5 text-[10px] font-medium text-[#2B2644]">
                Owner
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 shadow-2xs">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F0FDF4] text-[#15803D]">
                  <FileText size={15} strokeWidth={1.75} />
                </span>
                <div className="min-w-0">
                  <div className="truncate text-[12px] font-semibold text-[#111111]">
                    Compensation_Audit.xlsx
                  </div>
                  <div className="text-[11px] text-[#98A2B3]">
                    View Once · Expires 24h
                  </div>
                </div>
              </div>
              <span className="shrink-0 rounded-full bg-[#F0FDF4] px-2 py-0.5 text-[10px] font-medium text-[#15803D]">
                Scoped
              </span>
            </div>
          </div>

          {/* Metallic seal bar */}
          <div className="mt-4 flex items-center justify-between rounded-xl bg-[#2B2644] px-4 py-3 text-white">
            <div className="flex items-center gap-2 text-[12px] font-medium">
              <Lock size={14} strokeWidth={1.75} />
              <span>Append-Only SHA-256 Audit</span>
            </div>
            <span className="font-mono text-[11px] text-white/75">
              Verified
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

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
      <div className="relative overflow-hidden rounded-[24px] border border-[#E5E7EB] bg-[radial-gradient(ellipse_85%_80%_at_90%_20%,#ECEAF2_0%,#F3F2F8_42%,#F9FAFB_100%)] px-6 py-12 sm:px-10 sm:py-16 lg:min-h-[640px] lg:px-14 lg:py-20">
        <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-7">
            <p className="inline-flex items-center gap-2 rounded-full border border-[#2B2644]/15 bg-white/80 px-3.5 py-1 text-[13px] font-medium text-[#2B2644]">
              Your digital security, simplified.
            </p>

            <h1 className="mt-6 text-[44px] leading-[1.03] font-semibold tracking-[-0.035em] text-[#111111] sm:text-[58px] lg:text-[72px]">
              Your Documents.
              <br />
              Your Control.
            </h1>

            <p className="mt-6 max-w-xl text-[16px] leading-[1.6] text-[#667085] sm:text-[17px]">
              Store, manage and share sensitive documents with confidence.
              TrustVault brings your digital files, access permissions and
              activity into one secure workspace.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <Link
                href={vaultHref}
                className="inline-flex h-12 items-center gap-3 rounded-full bg-[#111111] pr-2.5 pl-6 text-[15px] font-medium text-white transition-colors duration-150 hover:bg-[#292929]"
              >
                <span>Open Your Vault</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#111111]">
                  <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
                </span>
              </Link>

              <a
                href="#features"
                className="inline-flex h-12 items-center justify-center rounded-full border border-[#D1D5DB] bg-white px-6 text-[15px] font-medium text-[#111111] transition-colors duration-150 hover:bg-[#F9FAFB]"
              >
                Explore Features
              </a>
            </div>

            <div className="mt-10 flex flex-wrap items-center gap-x-7 gap-y-3 border-t border-[#E5E7EB]/80 pt-6 text-[13px] font-medium text-[#667085]">
              <span className="inline-flex items-center gap-2">
                <Lock size={15} strokeWidth={1.75} className="text-[#2B2644]" aria-hidden="true" />
                <span>Secure Storage</span>
              </span>
              <span className="inline-flex items-center gap-2">
                <Share2 size={15} strokeWidth={1.75} className="text-[#2B2644]" aria-hidden="true" />
                <span>Controlled Sharing</span>
              </span>
              <span className="inline-flex items-center gap-2">
                <Activity size={15} strokeWidth={1.75} className="text-[#2B2644]" aria-hidden="true" />
                <span>Activity Monitoring</span>
              </span>
            </div>
          </div>

          <div className="lg:col-span-5">
            <VaultVisualArtwork />
          </div>
        </div>
      </div>
    </section>
  );
}
