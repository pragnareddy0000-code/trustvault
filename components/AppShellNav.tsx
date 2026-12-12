"use client";

import { useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import {
  ChevronRight,
  ChevronsUpDown,
  KeyRound,
  LogOut,
  Menu,
  MonitorSmartphone,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  UserRound,
  X,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { TrustVaultLogo } from "@/components/ui/TrustVaultLogo";
import { UserAvatar } from "@/components/ui/UserAvatar";
import type { NavItem } from "./appShellNavItems";

export type SignOutHandler = () => Promise<{ error?: string } | void>;

function AccountDropdown({
  userId,
  initialAvatarUrl,
  displayName,
  userEmail,
  userRole,
  signOutAction,
  triggerVariant,
  expanded = true,
  onSignOutError,
}: {
  userId: string;
  initialAvatarUrl?: string | null;
  displayName: string;
  userEmail: string;
  userRole: "user" | "admin";
  signOutAction: SignOutHandler;
  triggerVariant: "sidebar" | "header";
  expanded?: boolean;
  onSignOutError: (message: string | null) => void;
}) {
  const [isPending, startTransition] = useTransition();

  function handleSignOut() {
    if (isPending) return;
    onSignOutError(null);
    startTransition(async () => {
      try {
        const res = await signOutAction();
        if (res && typeof res === "object" && res.error) {
          onSignOutError(res.error);
        }
      } catch (err) {
        // Re-throw Next.js redirect errors so navigation completes normally
        if (
          err &&
          typeof err === "object" &&
          "digest" in err &&
          typeof (err as { digest?: unknown }).digest === "string" &&
          (err as { digest: string }).digest.startsWith("NEXT_REDIRECT")
        ) {
          throw err;
        }
        onSignOutError("Could not sign out. Please try again.");
      }
    });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {triggerVariant === "sidebar" ? (
          <button
            type="button"
            aria-label="Open account menu"
            className={`flex w-full items-center rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-2 text-left transition hover:border-[#D1D5DB] hover:bg-[#F3F4F6] ${
              expanded ? "justify-between gap-2.5" : "justify-center"
            }`}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <UserAvatar
                userId={userId}
                initialSrc={initialAvatarUrl}
                name={displayName}
                email={userEmail}
                size="md"
              />
              {expanded && (
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-semibold text-[#111111]">
                    {displayName}
                  </div>
                  <div className="truncate text-[11px] text-[#667085]">
                    {userEmail}
                  </div>
                </div>
              )}
            </div>
            {expanded && (
              <ChevronsUpDown
                size={15}
                strokeWidth={1.75}
                aria-hidden="true"
                className="shrink-0 text-[#667085]"
              />
            )}
          </button>
        ) : (
          <button
            type="button"
            aria-label="Open account menu"
            className="flex items-center gap-2.5 rounded-full border border-[#E5E7EB] bg-white py-1 pr-3 pl-1 transition hover:border-[#D1D5DB] hover:bg-[#F9FAFB]"
          >
            <UserAvatar
              userId={userId}
              initialSrc={initialAvatarUrl}
              name={displayName}
              email={userEmail}
              size="sm"
            />
            <span className="hidden max-w-[140px] truncate text-[13px] font-medium text-[#111111] sm:inline">
              {displayName}
            </span>
            <ChevronsUpDown
              size={14}
              strokeWidth={1.75}
              aria-hidden="true"
              className="hidden text-[#667085] sm:inline"
            />
          </button>
        )}
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align={triggerVariant === "sidebar" ? "start" : "end"}
        side={triggerVariant === "sidebar" ? "top" : "bottom"}
        sideOffset={8}
        className="w-60"
      >
        <DropdownMenuLabel className="px-2.5 py-2 font-normal">
          <div className="flex items-center gap-2.5">
            <UserAvatar
              userId={userId}
              initialSrc={initialAvatarUrl}
              name={displayName}
              email={userEmail}
              size="sm"
            />
            <div className="min-w-0">
              <div className="truncate text-[13px] font-semibold text-[#111111]">
                {displayName}
              </div>
              <div className="truncate text-[11px] text-[#667085]">
                {userEmail}
              </div>
            </div>
          </div>
          {userRole === "admin" && (
            <span className="mt-2 inline-flex rounded-full border border-[#DDD6FE] bg-[#ECEAF2] px-2 py-0.5 text-[10px] font-semibold text-[#2B2644]">
              Administrator
            </span>
          )}
        </DropdownMenuLabel>

        <DropdownMenuSeparator />

        <DropdownMenuItem asChild>
          <Link href="/dashboard/profile?tab=account">
            <UserRound size={15} strokeWidth={1.75} />
            <span>My Account</span>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/dashboard/profile?tab=password">
            <KeyRound size={15} strokeWidth={1.75} />
            <span>Change Password</span>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/dashboard/profile?tab=sessions">
            <MonitorSmartphone size={15} strokeWidth={1.75} />
            <span>Active Sessions</span>
          </Link>
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        <DropdownMenuItem
          variant="destructive"
          disabled={isPending}
          onSelect={(e) => {
            e.preventDefault();
            handleSignOut();
          }}
        >
          <LogOut size={15} strokeWidth={1.75} />
          <span>{isPending ? "Signing out..." : "Sign Out"}</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function DesktopSidebar({
  userId,
  initialAvatarUrl,
  displayName,
  userEmail,
  userRole,
  expanded,
  reduced,
  navItems,
  signOutAction,
  onToggleExpand,
  onSignOutError,
}: {
  userId: string;
  initialAvatarUrl?: string | null;
  displayName: string;
  userEmail: string;
  userRole: "user" | "admin";
  expanded: boolean;
  reduced: boolean | null;
  navItems: NavItem[];
  signOutAction: SignOutHandler;
  onToggleExpand: (next: boolean) => void;
  onSignOutError: (message: string | null) => void;
}) {
  return (
    <aside
      aria-label="Primary sidebar"
      className={`hidden shrink-0 flex-col justify-between border-r border-[#E5E7EB] bg-white md:sticky md:top-0 md:flex md:h-screen ${
        reduced ? "" : "transition-[width] duration-200 ease-out"
      } ${expanded ? "w-[248px]" : "w-[72px]"}`}
    >
      <div className="flex min-h-0 flex-1 flex-col">
        {/* Brand header */}
        <div
          className={`flex h-[72px] items-center border-b border-[#E5E7EB] px-4 ${
            expanded ? "justify-between" : "justify-center"
          }`}
        >
          <Link
            href="/dashboard"
            aria-label="TrustVault dashboard home"
            className="flex min-w-0 items-center rounded-lg focus-visible:outline-offset-4"
          >
            <TrustVaultLogo
              variant="dark"
              size="sm"
              showWordmark={expanded}
            />
          </Link>

          {expanded && (
            <button
              type="button"
              onClick={() => onToggleExpand(false)}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#667085] transition hover:bg-[#F5F5F5] hover:text-[#111111]"
            >
              <PanelLeftClose size={17} strokeWidth={1.75} aria-hidden="true" />
            </button>
          )}
        </div>

        {!expanded && (
          <div className="flex justify-center px-3 pt-3">
            <button
              type="button"
              onClick={() => onToggleExpand(true)}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="inline-flex h-9 w-10 items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#667085] transition hover:bg-[#F5F5F5] hover:text-[#111111]"
            >
              <PanelLeftOpen size={17} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Navigation links */}
        <nav
          aria-label="Workspace navigation"
          className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-4"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                title={!expanded ? item.label : undefined}
                aria-label={item.label}
                aria-current={item.active ? "page" : undefined}
                className={`group flex h-10 items-center rounded-lg transition-colors duration-150 ${
                  expanded ? "justify-start gap-3 px-3" : "justify-center px-0"
                } ${
                  item.active
                    ? "bg-[#ECEAF2] font-semibold text-[#2B2644]"
                    : "font-medium text-[#667085] hover:bg-[#F5F5F5] hover:text-[#111111]"
                }`}
              >
                <Icon
                  size={18}
                  strokeWidth={item.active ? 2 : 1.75}
                  aria-hidden="true"
                  className={
                    item.active
                      ? "shrink-0 text-[#2B2644]"
                      : "shrink-0 text-[#667085] group-hover:text-[#111111]"
                  }
                />
                {expanded && (
                  <span className="truncate text-[13px]">{item.label}</span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Bottom account section */}
      <div className="border-t border-[#E5E7EB] p-3">
        <AccountDropdown
          userId={userId}
          initialAvatarUrl={initialAvatarUrl}
          displayName={displayName}
          userEmail={userEmail}
          userRole={userRole}
          signOutAction={signOutAction}
          triggerVariant="sidebar"
          expanded={expanded}
          onSignOutError={onSignOutError}
        />
      </div>
    </aside>
  );
}

export function MobileDrawer({
  open,
  reduced,
  userId,
  initialAvatarUrl,
  displayName,
  userEmail,
  userRole,
  navItems,
  signOutAction,
  onClose,
  onSignOutError,
}: {
  open: boolean;
  reduced: boolean | null;
  userId: string;
  initialAvatarUrl?: string | null;
  displayName: string;
  userEmail: string;
  userRole: "user" | "admin";
  navItems: NavItem[];
  signOutAction: SignOutHandler;
  onClose: () => void;
  onSignOutError: (message: string | null) => void;
}) {
  return (
    <AnimatePresence>
      {open && (
        <m.div
          initial={reduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduced ? 0 : 0.16 }}
          className="fixed inset-0 z-50 flex bg-black/40 md:hidden"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <m.aside
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation menu"
            initial={reduced ? false : { x: -264 }}
            animate={{ x: 0 }}
            exit={reduced ? { opacity: 0 } : { x: -264 }}
            transition={{ duration: reduced ? 0 : 0.2, ease: "easeOut" }}
            className="flex h-full w-[264px] flex-col justify-between border-r border-[#E5E7EB] bg-white p-4 shadow-xl"
          >
            <div className="space-y-5 overflow-y-auto">
              <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-4">
                <Link
                  href="/dashboard"
                  onClick={onClose}
                  className="inline-flex items-center"
                >
                  <TrustVaultLogo variant="dark" size="sm" />
                </Link>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close navigation menu"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#667085] hover:text-[#111111]"
                >
                  <X size={16} strokeWidth={1.75} aria-hidden="true" />
                </button>
              </div>

              <nav aria-label="Mobile drawer navigation" className="space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={onClose}
                      aria-current={item.active ? "page" : undefined}
                      className={`flex h-10 items-center gap-3 rounded-lg px-3 text-[13px] transition ${
                        item.active
                          ? "bg-[#ECEAF2] font-semibold text-[#2B2644]"
                          : "font-medium text-[#667085] hover:bg-[#F5F5F5] hover:text-[#111111]"
                      }`}
                    >
                      <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>

            <div className="border-t border-[#E5E7EB] pt-3">
              <AccountDropdown
                userId={userId}
                initialAvatarUrl={initialAvatarUrl}
                displayName={displayName}
                userEmail={userEmail}
                userRole={userRole}
                signOutAction={signOutAction}
                triggerVariant="sidebar"
                expanded
                onSignOutError={onSignOutError}
              />
            </div>
          </m.aside>
        </m.div>
      )}
    </AnimatePresence>
  );
}

export function TopHeaderBar({
  userId,
  initialAvatarUrl,
  displayName,
  userEmail,
  userRole,
  breadcrumbSection,
  breadcrumbTitle,
  mobileDrawerOpen,
  signOutAction,
  onOpenMobileDrawer,
  onSignOutError,
}: {
  userId: string;
  initialAvatarUrl?: string | null;
  displayName: string;
  userEmail: string;
  userRole: "user" | "admin";
  breadcrumbSection: string;
  breadcrumbTitle: string;
  mobileDrawerOpen: boolean;
  signOutAction: SignOutHandler;
  onOpenMobileDrawer: () => void;
  onSignOutError: (message: string | null) => void;
}) {
  const router = useRouter();
  const [searchTerm, setSearchTerm] = useState("");

  function handleSearchSubmit(e: FormEvent) {
    e.preventDefault();
    const q = searchTerm.trim();
    if (q) {
      router.push(`/dashboard/my-documents?q=${encodeURIComponent(q)}`);
    } else {
      router.push("/dashboard/my-documents");
    }
  }

  return (
    <header className="sticky top-0 z-30 flex h-[72px] shrink-0 items-center justify-between gap-4 border-b border-[#E5E7EB] bg-white/95 px-4 backdrop-blur-xs sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileDrawer}
          aria-label="Open navigation menu"
          aria-expanded={mobileDrawerOpen}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#111111] transition hover:bg-[#F5F5F5] md:hidden"
        >
          <Menu size={17} strokeWidth={1.75} aria-hidden="true" />
        </button>

        <nav
          aria-label="Breadcrumb"
          className="flex min-w-0 items-center gap-1.5 text-[13px]"
        >
          <Link
            href="/dashboard"
            className="hidden font-medium text-[#667085] transition hover:text-[#111111] sm:inline"
          >
            TrustVault
          </Link>
          <ChevronRight
            size={14}
            strokeWidth={1.75}
            aria-hidden="true"
            className="hidden shrink-0 text-[#98A2B3] sm:inline"
          />
          <span className="hidden text-[#667085] lg:inline">
            {breadcrumbSection}
          </span>
          <ChevronRight
            size={14}
            strokeWidth={1.75}
            aria-hidden="true"
            className="hidden shrink-0 text-[#98A2B3] lg:inline"
          />
          <span className="truncate font-semibold text-[#111111]">
            {breadcrumbTitle}
          </span>
        </nav>
      </div>

      <div className="flex items-center gap-3">
        <form
          onSubmit={handleSearchSubmit}
          role="search"
          aria-label="Search documents"
          className="relative hidden sm:block"
        >
          <Search
            size={15}
            strokeWidth={1.75}
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#98A2B3]"
          />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search documents..."
            aria-label="Search documents"
            className="h-9 w-52 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] pr-3 pl-9 text-[13px] text-[#111111] placeholder-[#98A2B3] transition focus:border-[#2B2644] focus:bg-white focus:outline-none lg:w-64"
          />
        </form>

        <AccountDropdown
          userId={userId}
          initialAvatarUrl={initialAvatarUrl}
          displayName={displayName}
          userEmail={userEmail}
          userRole={userRole}
          signOutAction={signOutAction}
          triggerVariant="header"
          onSignOutError={onSignOutError}
        />
      </div>
    </header>
  );
}
