import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "cn";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-2xl border border-[#E5E7EB] bg-white px-6 py-12 text-center",
        className
      )}
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#ECEAF2] text-[#2B2644]">
        <Icon size={22} strokeWidth={1.75} aria-hidden="true" />
      </div>
      <h3 className="mt-4 text-[16px] font-semibold text-[#111111]">{title}</h3>
      <p className="mt-1.5 max-w-md text-[13px] leading-relaxed text-[#667085]">
        {description}
      </p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
