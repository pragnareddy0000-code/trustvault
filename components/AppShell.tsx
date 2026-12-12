"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useReducedMotion } from "motion/react";
import { AlertCircle, X } from "lucide-react";
import { seedUserAvatar } from "@/lib/profile/avatar-storage";
import {
  buildNavItems,
  getDashboardBreadcrumb,
} from "./appShellNavItems";
import {
  DesktopSidebar,
  MobileDrawer,
  TopHeaderBar,
  type SignOutHandler,
} from "./AppShellNav";

interface AppShellProps {
  userId: string;
  userName: string | null;
  userEmail: string;
  userRole: "user" | "admin";
  initialAvatarUrl?: string | null;
  signOutAction: SignOutHandler;
  children: ReactNode;
}

export function AppShell({
  userId,
  userName,
  userEmail,
  userRole,
  initialAvatarUrl = null,
  signOutAction,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const reduced = useReducedMotion();
  const [expanded, setExpanded] = useState(true);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [lastPathname, setLastPathname] = useState(pathname);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  if (lastPathname !== pathname) {
    setLastPathname(pathname);
    if (mobileDrawerOpen) {
      setMobileDrawerOpen(false);
    }
  }

  const displayName = userName?.trim() || userEmail;
  const navItems = buildNavItems(pathname);
  const breadcrumb = getDashboardBreadcrumb(pathname);

  useEffect(() => {
    seedUserAvatar(userId, initialAvatarUrl);
  }, [initialAvatarUrl, userId]);

  useEffect(() => {
    if (!mobileDrawerOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setMobileDrawerOpen(false);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [mobileDrawerOpen]);

  return (
    <div className="min-h-screen bg-[#F5F5F5] text-[#111111] md:flex">
      <DesktopSidebar
        userId={userId}
        initialAvatarUrl={initialAvatarUrl}
        displayName={displayName}
        userEmail={userEmail}
        userRole={userRole}
        expanded={expanded}
        reduced={reduced}
        navItems={navItems}
        signOutAction={signOutAction}
        onToggleExpand={setExpanded}
        onSignOutError={setSignOutError}
      />

      <MobileDrawer
        open={mobileDrawerOpen}
        reduced={reduced}
        userId={userId}
        initialAvatarUrl={initialAvatarUrl}
        displayName={displayName}
        userEmail={userEmail}
        userRole={userRole}
        navItems={navItems}
        signOutAction={signOutAction}
        onClose={() => setMobileDrawerOpen(false)}
        onSignOutError={setSignOutError}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopHeaderBar
          userId={userId}
          initialAvatarUrl={initialAvatarUrl}
          displayName={displayName}
          userEmail={userEmail}
          userRole={userRole}
          breadcrumbSection={breadcrumb.section}
          breadcrumbTitle={breadcrumb.pageTitle}
          mobileDrawerOpen={mobileDrawerOpen}
          signOutAction={signOutAction}
          onOpenMobileDrawer={() => setMobileDrawerOpen(true)}
          onSignOutError={setSignOutError}
        />

        {signOutError && (
          <div
            role="alert"
            className="mx-auto mt-4 flex w-full max-w-[1360px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8"
          >
            <div className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-[13px] text-[#DC2626]">
              <span className="flex items-center gap-2">
                <AlertCircle size={15} strokeWidth={1.75} aria-hidden="true" />
                <span>{signOutError}</span>
              </span>
              <button
                type="button"
                onClick={() => setSignOutError(null)}
                aria-label="Dismiss sign-out error"
                className="rounded p-1 hover:bg-white/60"
              >
                <X size={14} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-[1360px] flex-1 p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
