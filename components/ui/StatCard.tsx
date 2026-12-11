import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { cn } from "cn";

interface StatCardProps {
  label: string;
  value: string | number;
  icon: LucideIcon;
  meta?: string;
  href?: string;
  className?: string;
}

export function StatCard({
  label,
  value,
  icon: Icon,
  meta,
  href,
  className,
}: StatCardProps) {
  const inner = (
    <div
      className={cn(
        "flex h-full flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white p-5 transition-all duration-150",
        href && "hover:border-[#2B2644]/30 hover:shadow-[0_4px_16px_-4px_rgba(43,38,68,0.08)]",
        className
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-[12px] font-medium text-[#667085]">{label}</span>
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] text-[#2B2644]">
          <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
        </span>
      </div>
      <div className="mt-3">
        <div className="tabular-nums text-[28px] leading-none font-semibold tracking-[-0.02em] text-[#111111]">
          {typeof value === "number" ? value.toLocaleString() : value}
        </div>
        {meta && (
          <p className="mt-2 truncate text-[12px] text-[#98A2B3]">{meta}</p>
        )}
      </div>
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="block h-full focus-visible:rounded-2xl">
        {inner}
      </Link>
    );
  }
  return inner;
}
