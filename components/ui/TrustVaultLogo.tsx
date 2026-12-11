import { cn } from "cn";

interface TrustVaultLogoProps {
  variant?: "dark" | "light";
  showWordmark?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function TrustVaultLogo({
  variant = "dark",
  showWordmark = true,
  size = "md",
  className,
}: TrustVaultLogoProps) {
  const iconDim = size === "sm" ? 28 : size === "lg" ? 36 : 32;
  const wordmarkClass =
    size === "sm"
      ? "text-[15px] font-semibold tracking-[-0.02em]"
      : size === "lg"
        ? "text-[19px] font-semibold tracking-[-0.02em]"
        : "text-[16px] font-semibold tracking-[-0.02em]";

  const isLight = variant === "light";

  return (
    <span className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <span
        aria-hidden="true"
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-[10px] border transition-colors",
          isLight
            ? "border-white/20 bg-white/10 text-white"
            : "border-[#2B2644]/15 bg-[#2B2644] text-white"
        )}
        style={{ width: iconDim, height: iconDim }}
      >
        <svg
          width={Math.round(iconDim * 0.56)}
          height={Math.round(iconDim * 0.56)}
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M12 2.5L4.5 5.8V11.6C4.5 16.4 7.7 20.6 12 21.8C16.3 20.6 19.5 16.4 19.5 11.6V5.8L12 2.5Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <rect
            x="9.25"
            y="10.25"
            width="5.5"
            height="4.75"
            rx="1.2"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          <path
            d="M10.5 10.25V8.9C10.5 8.07 11.17 7.4 12 7.4C12.83 7.4 13.5 8.07 13.5 8.9V10.25"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      </span>
      {showWordmark && (
        <span
          className={cn(
            wordmarkClass,
            isLight ? "text-white" : "text-[#111111]"
          )}
        >
          TrustVault
        </span>
      )}
    </span>
  );
}
