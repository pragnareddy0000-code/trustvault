"use client";

import { cn } from "cn";
import { UserRound } from "lucide-react";
import { useUserAvatar } from "@/lib/profile/avatar-storage";
import { getInitials } from "@/lib/utils/format";

interface UserAvatarProps {
  userId?: string | null;
  initialSrc?: string | null;
  name?: string | null;
  email?: string;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps["size"]>, string> = {
  sm: "h-8 w-8 text-xs",
  md: "h-9 w-9 text-xs",
  lg: "h-12 w-12 text-sm",
  xl: "h-20 w-20 text-xl",
};

export function UserAvatar({
  userId,
  initialSrc,
  name,
  email,
  size = "md",
  className,
}: UserAvatarProps) {
  const avatarSrc = useUserAvatar(userId, initialSrc);
  const initials = name?.trim() || email?.trim() ? getInitials(name, email) : null;

  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#E5E7EB] bg-[#ECEAF2] font-semibold text-[#2B2644] select-none",
        SIZE_CLASSES[size],
        className
      )}
    >
      {avatarSrc ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={avatarSrc}
          alt={name?.trim() ? `${name} profile photo` : "Profile photo"}
          className="h-full w-full object-cover object-center"
        />
      ) : initials ? (
        <span>{initials}</span>
      ) : (
        <UserRound className="h-1/2 w-1/2" aria-hidden="true" />
      )}
    </span>
  );
}
