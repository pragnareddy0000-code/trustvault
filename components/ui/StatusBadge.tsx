import { cn } from "cn";

type BadgeTone = "success" | "warning" | "error" | "info" | "accent" | "neutral";

const TONE_MAP: Record<BadgeTone, { pill: string; dot: string }> = {
  success: {
    pill: "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]",
    dot: "bg-[#15803D]",
  },
  warning: {
    pill: "border-[#FDE68A] bg-[#FFFBEB] text-[#D97706]",
    dot: "bg-[#D97706]",
  },
  error: {
    pill: "border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]",
    dot: "bg-[#DC2626]",
  },
  info: {
    pill: "border-[#BFDBFE] bg-[#EFF6FF] text-[#2563EB]",
    dot: "bg-[#2563EB]",
  },
  accent: {
    pill: "border-[#DDD6FE] bg-[#ECEAF2] text-[#2B2644]",
    dot: "bg-[#2B2644]",
  },
  neutral: {
    pill: "border-[#E5E7EB] bg-[#F9FAFB] text-[#667085]",
    dot: "bg-[#667085]",
  },
};

export function StatusBadge({
  label,
  tone = "neutral",
  showDot = true,
  className,
}: {
  label: string;
  tone?: BadgeTone;
  showDot?: boolean;
  className?: string;
}) {
  const styles = TONE_MAP[tone];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap",
        styles.pill,
        className
      )}
    >
      {showDot && (
        <span
          aria-hidden="true"
          className={cn("h-1.5 w-1.5 rounded-full shrink-0", styles.dot)}
        />
      )}
      <span>{label}</span>
    </span>
  );
}

export function getPermissionBadgeInfo(permission?: string): {
  label: string;
  tone: BadgeTone;
} {
  switch (permission) {
    case "download":
      return { label: "Download Allowed", tone: "success" };
    case "view_once":
      return { label: "View Once", tone: "accent" };
    case "view":
      return { label: "View Only", tone: "info" };
    case "owner":
      return { label: "Owner", tone: "accent" };
    case "admin":
      return { label: "Admin", tone: "neutral" };
    default:
      return { label: permission || "Restricted", tone: "neutral" };
  }
}
