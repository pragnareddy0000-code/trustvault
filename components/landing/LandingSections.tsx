import {
  Activity,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Lock,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Upload,
} from "lucide-react";

export function LandingFeatures() {
  return (
    <section
      id="features"
      className="mx-auto w-full max-w-[88rem] px-4 py-16 sm:px-6 lg:px-8 lg:py-24"
    >
      <div className="max-w-2xl">
        <h2 className="text-[36px] leading-[1.08] font-semibold tracking-[-0.03em] text-[#111111] sm:text-[48px]">
          Meet your digital vault.
        </h2>
        <p className="mt-4 text-[16px] leading-relaxed text-[#667085]">
          One centralized workspace to organize important documents, manage
          access and stay informed about activity across your vault.
        </p>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
        {/* Card 1: Spans 2 columns */}
        <div className="flex flex-col justify-between rounded-[24px] border border-[#E5E7EB] bg-white p-6 sm:p-8 lg:col-span-2">
          <div>
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#ECEAF2] text-[#2B2644]">
              <FolderOpen size={19} strokeWidth={1.75} aria-hidden="true" />
            </div>
            <h3 className="mt-5 text-[20px] font-semibold tracking-[-0.015em] text-[#111111]">
              Your files, organized.
            </h3>
            <p className="mt-2 text-[14px] leading-relaxed text-[#667085]">
              Upload PDFs, spreadsheets, presentations, and images up to 4 MB.
              Every file stays private to its owner until you explicitly grant
              access.
            </p>
          </div>

          {/* Authentic TrustVault UI Preview */}
          <div className="mt-6 overflow-hidden rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB]">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] bg-white px-4 py-2.5 text-[12px]">
              <span className="font-semibold text-[#111111]">My Documents</span>
              <span className="rounded-md bg-[#111111] px-2.5 py-1 text-[11px] font-medium text-white">
                Upload Document
              </span>
            </div>
            <div className="divide-y divide-[#E5E7EB] bg-white">
              <div className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FEF2F2] text-[#DC2626]">
                    <FileText size={15} strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-[13px] font-medium text-[#111111]">
                      Employment_Agreement.pdf
                    </div>
                    <div className="text-[11px] text-[#98A2B3]">
                      PDF · 1.42 MB
                    </div>
                  </div>
                </div>
                <span className="shrink-0 rounded-full border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-0.5 text-[11px] font-medium text-[#667085]">
                  Private
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F0FDF4] text-[#15803D]">
                    <FileSpreadsheet size={15} strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-[13px] font-medium text-[#111111]">
                      Q4_Financial_Model.xlsx
                    </div>
                    <div className="text-[11px] text-[#98A2B3]">
                      Excel · 842 KB
                    </div>
                  </div>
                </div>
                <span className="shrink-0 rounded-full border border-[#DDD6FE] bg-[#ECEAF2] px-2.5 py-0.5 text-[11px] font-medium text-[#2B2644]">
                  Shared
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Card 2: Dark purple */}
        <div className="flex flex-col justify-between rounded-[24px] bg-[#2B2644] p-6 text-white sm:p-7">
          <div>
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white">
              <Share2 size={19} strokeWidth={1.75} aria-hidden="true" />
            </div>
            <h3 className="mt-5 text-[20px] font-semibold tracking-[-0.015em]">
              Share with confidence.
            </h3>
            <p className="mt-2 text-[14px] leading-relaxed text-white/75">
              Grant View Only, View Once, or Download permissions to registered
              users with timed expiration and immediate revocation.
            </p>
          </div>

          <div className="mt-6 space-y-2 rounded-2xl border border-white/10 bg-white/[0.06] p-3.5 text-[12px]">
            <div className="flex items-center justify-between">
              <span className="text-white/90">View Once</span>
              <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-medium text-white">
                Single open
              </span>
            </div>
            <div className="flex items-center justify-between text-white/75">
              <span>View Only</span>
              <span className="text-[11px]">Inline stream</span>
            </div>
            <div className="flex items-center justify-between text-white/75">
              <span>Expiry</span>
              <span className="inline-flex items-center gap-1 text-[11px]">
                <Clock size={11} aria-hidden="true" />
                Auto-revokes
              </span>
            </div>
          </div>
        </div>

        {/* Card 3: Dark purple */}
        <div className="flex flex-col justify-between rounded-[24px] bg-[#1E1A30] p-6 text-white sm:p-7">
          <div>
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white">
              <ClipboardList size={19} strokeWidth={1.75} aria-hidden="true" />
            </div>
            <h3 className="mt-5 text-[20px] font-semibold tracking-[-0.015em]">
              Every action, accounted for.
            </h3>
            <p className="mt-2 text-[14px] leading-relaxed text-white/75">
              Uploads, inline views, downloads, share changes, denials, and
              session events are recorded in a tamper-evident SHA-256 ledger.
            </p>
          </div>

          <div className="mt-6 space-y-2 rounded-2xl border border-white/10 bg-white/[0.06] p-3.5 text-[12px]">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-emerald-300">
                <CheckCircle2 size={13} aria-hidden="true" />
                Allowed
              </span>
              <span className="font-mono text-[11px] text-white/60">
                Viewed inline
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-rose-300">
                <ShieldAlert size={13} aria-hidden="true" />
                Denied
              </span>
              <span className="font-mono text-[11px] text-white/60">
                Expired grant
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

const STEPS = [
  {
    number: "01",
    title: "Upload",
    description:
      "Add documents to your personal vault. File types and magic bytes are validated on upload and stored privately by default.",
    icon: Upload,
  },
  {
    number: "02",
    title: "Manage & Share",
    description:
      "Organize documents and control access using View Only, View Once, or Download grants with optional expiration.",
    icon: Share2,
  },
  {
    number: "03",
    title: "Stay Informed",
    description:
      "Review activity and monitor document access across your vault with real-time updates and session visibility.",
    icon: Activity,
  },
];

export function LandingHowItWorks() {
  return (
    <section
      id="how-it-works"
      className="mx-auto w-full max-w-[88rem] px-4 py-16 sm:px-6 lg:px-8 lg:py-24"
    >
      <div className="rounded-[24px] border border-[#E5E7EB] bg-white px-6 py-12 sm:px-10 sm:py-14 lg:px-14">
        <div className="max-w-xl">
          <p className="text-[13px] font-semibold tracking-wide text-[#2B2644] uppercase">
            How it works
          </p>
          <h2 className="mt-2 text-[34px] leading-[1.1] font-semibold tracking-[-0.03em] text-[#111111] sm:text-[44px]">
            Security made simple.
          </h2>
        </div>

        <div className="relative mt-10 grid grid-cols-1 gap-8 md:grid-cols-3 md:gap-6">
          {STEPS.map((step, index) => {
            const Icon = step.icon;
            return (
              <div key={step.number} className="relative flex flex-col">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#DDD6FE] bg-[#ECEAF2] text-[#2B2644]">
                    <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <span className="font-mono text-[13px] font-semibold text-[#98A2B3]">
                    {step.number}
                  </span>
                  {index < STEPS.length - 1 && (
                    <div
                      aria-hidden="true"
                      className="hidden h-px flex-1 bg-[#E5E7EB] md:block"
                    />
                  )}
                </div>

                <h3 className="mt-5 text-[18px] font-semibold text-[#111111]">
                  {step.title}
                </h3>
                <p className="mt-2 text-[14px] leading-relaxed text-[#667085]">
                  {step.description}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

const VERIFIED_SECURITY_FEATURES = [
  {
    title: "Server-enforced permissions on every request",
    detail:
      "Every metadata, preview, and download call checks live ownership or active share grants in PostgreSQL.",
  },
  {
    title: "No public share URLs exposed",
    detail:
      "Files stream through authenticated TrustVault endpoints rather than exposing direct storage links.",
  },
  {
    title: "Append-only SHA-256 audit log",
    detail:
      "Document and account actions are recorded in a hash-chained ledger with database triggers preventing edits or deletes.",
  },
  {
    title: "Email-verified accounts & session revocation",
    detail:
      "New accounts verify mailbox ownership by OTP, and users can inspect and revoke other active sessions.",
  },
];

export function LandingSecurity() {
  return (
    <section
      id="security"
      className="mx-auto w-full max-w-[88rem] px-4 py-16 sm:px-6 lg:px-8 lg:py-24"
    >
      <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="lg:col-span-5">
          <p className="text-[13px] font-semibold tracking-wide text-[#2B2644] uppercase">
            Access &amp; Integrity
          </p>
          <h2 className="mt-2 text-[34px] leading-[1.1] font-semibold tracking-[-0.03em] text-[#111111] sm:text-[46px]">
            Built around your privacy.
          </h2>
          <p className="mt-4 text-[16px] leading-relaxed text-[#667085]">
            TrustVault keeps uploaded files private by default, enforces scoped
            sharing permissions on every request, and maintains a verifiable
            record of document and session events.
          </p>
          <div className="mt-6 flex flex-wrap gap-3 text-[13px] font-medium text-[#111111]">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#E5E7EB] bg-white px-3.5 py-1.5">
              <Lock size={14} className="text-[#2B2644]" aria-hidden="true" />
              Private by default
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-[#E5E7EB] bg-white px-3.5 py-1.5">
              <ShieldCheck size={14} className="text-[#2B2644]" aria-hidden="true" />
              Immediate revocation
            </span>
          </div>
        </div>

        <div className="lg:col-span-7">
          <div className="overflow-hidden rounded-[24px] bg-[#2B2644] p-6 text-white shadow-sm sm:p-8">
            <div className="flex items-center justify-between border-b border-white/12 pb-5">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10">
                  <ShieldCheck size={20} strokeWidth={1.75} aria-hidden="true" />
                </span>
                <div>
                  <div className="text-[15px] font-semibold">
                    TrustVault Security Model
                  </div>
                  <div className="text-[12px] text-white/65">
                    Enforced at the application and database layers
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-5 divide-y divide-white/10">
              {VERIFIED_SECURITY_FEATURES.map((item) => (
                <div key={item.title} className="flex items-start gap-3.5 py-4 first:pt-1 last:pb-1">
                  <CheckCircle2
                    size={17}
                    strokeWidth={1.75}
                    aria-hidden="true"
                    className="mt-0.5 shrink-0 text-[#C4B5FD]"
                  />
                  <div>
                    <div className="text-[14px] font-semibold text-white">
                      {item.title}
                    </div>
                    <p className="mt-1 text-[13px] leading-relaxed text-white/70">
                      {item.detail}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
