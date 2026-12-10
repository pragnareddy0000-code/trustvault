"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import {
  ChevronLeft,
  ChevronRight,
  FileText,
  LayoutGrid,
  LogOut,
  Menu,
  Share2,
  ShieldCheck,
  User,
  X,
} from "lucide-react";

interface AppShellProps {
  userName: string | null;
  userEmail: string;
  userRole: "user" | "admin";
  signOutAction: () => Promise<void>;
  children: ReactNode;
}

export function AppShell({
  userName,
  userEmail,
  userRole,
  signOutAction,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const reduced = useReducedMotion();
  const [expanded, setExpanded] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const displayName = userName?.trim() || userEmail;

  const navItems = [
    {
      href: "/dashboard",
      label: "Overview",
      icon: LayoutGrid,
      active: pathname === "/dashboard",
    },
    {
      href: "/dashboard/my-documents",
      label: "My documents",
      icon: FileText,
      active: pathname.startsWith("/dashboard/my-documents"),
    },
    {
      href: "/dashboard/shared-with-me",
      label: "Shared with me",
      icon: Share2,
      active: pathname.startsWith("/dashboard/shared-with-me"),
    },
    {
      href: "/dashboard/audit",
      label: "Audit log",
      icon: ShieldCheck,
      active: pathname.startsWith("/dashboard/audit"),
    },
    {
      href: "/dashboard/profile",
      label: "Profile",
      icon: User,
      active: pathname.startsWith("/dashboard/profile"),
    },
  ];

  useEffect(() => {
    setMobileDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileDrawerOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setMobileDrawerOpen(false);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [mobileDrawerOpen]);

  return (
    <div className="min-h-screen md:flex">
      {/* Desktop Sliding Sidebar (64px icon rail <-> 220px expanded menu) */}
      <aside
        aria-label="Primary sidebar"
        className={`hidden shrink-0 flex-col justify-between border-r border-[var(--border-subtle)] bg-[#090E1E]/95 py-4 md:sticky md:top-0 md:flex md:h-screen ${
          reduced ? "" : "transition-[width] duration-200 ease-out"
        } ${expanded ? "w-[220px]" : "w-16"}`}
      >
        <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-3">
          <div
            className={`flex items-center ${
              expanded ? "justify-between" : "justify-center"
            }`}
          >
            <Link
              href="/dashboard"
              aria-label="TrustVault home"
              className="group relative flex h-10 items-center gap-2.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2.5 text-[var(--accent-teal)] transition hover:border-[var(--accent-teal)]/50"
            >
              <ShieldCheck
                size={18}
                strokeWidth={1.75}
                aria-hidden="true"
                className="shrink-0"
              />
              {expanded && (
                <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
                  TrustVault
                </span>
              )}
              {!expanded && (
                <span
                  role="tooltip"
                  className="pointer-events-none absolute left-12 z-50 whitespace-nowrap rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-panel-elevated)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                >
                  TrustVault
                </span>
              )}
            </Link>

            {expanded && (
              <button
                type="button"
                onClick={() => setExpanded(false)}
                aria-label="Collapse side menu"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-panel)] text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              >
                <ChevronLeft size={15} strokeWidth={1.75} aria-hidden="true" />
              </button>
            )}
          </div>

          {!expanded && (
            <button
              type="button"
              onClick={() => setExpanded(true)}
              aria-label="Expand side menu"
              className="group relative mx-auto flex h-8 w-10 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-panel)] text-[var(--text-secondary)] transition hover:border-[var(--accent-teal)]/50 hover:text-[var(--accent-teal)]"
            >
              <ChevronRight size={15} strokeWidth={1.75} aria-hidden="true" />
              <span
                role="tooltip"
                className="pointer-events-none absolute left-12 z-50 whitespace-nowrap rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-panel-elevated)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
              >
                Expand menu
              </span>
            </button>
          )}

          <nav aria-label="Workspace navigation" className="flex flex-col gap-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-label={item.label}
                  aria-current={item.active ? "page" : undefined}
                  className={`group relative flex h-10 items-center rounded-full border transition ${
                    expanded ? "justify-start gap-3 px-3" : "justify-center"
                  } ${
                    item.active
                      ? "border-[var(--accent-teal)]/70 bg-[var(--accent-teal-dim)] text-[var(--accent-teal)] shadow-[0_0_16px_rgba(62,230,195,0.28)]"
                      : "border-transparent bg-transparent text-[var(--text-secondary)] hover:border-[var(--border-subtle)] hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Icon
                    size={18}
                    strokeWidth={1.75}
                    aria-hidden="true"
                    className="shrink-0"
                  />
                  {expanded && (
                    <span className="truncate text-xs font-medium">
                      {item.label}
                    </span>
                  )}
                  {!expanded && (
                    <span
                      role="tooltip"
                      className="pointer-events-none absolute left-12 z-50 whitespace-nowrap rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-panel-elevated)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                    >
                      {item.label}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="px-3 pt-3">
          <form action={signOutAction}>
            <button
              type="submit"
              aria-label="Sign out"
              className={`group relative flex h-10 w-full items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-panel)] text-[var(--text-secondary)] transition hover:border-[var(--accent-red)]/50 hover:text-[var(--accent-red)] ${
                expanded ? "justify-start gap-3 px-3" : "justify-center"
              }`}
            >
              <LogOut
                size={17}
                strokeWidth={1.75}
                aria-hidden="true"
                className="shrink-0"
              />
              {expanded && (
                <span className="truncate text-xs font-medium">Sign out</span>
              )}
              {!expanded && (
                <span
                  role="tooltip"
                  className="pointer-events-none absolute left-12 z-50 whitespace-nowrap rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-panel-elevated)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                >
                  Sign out
                </span>
              )}
            </button>
          </form>
        </div>
      </aside>

      {/* Mobile Slide-Out Drawer */}
      <AnimatePresence>
        {mobileDrawerOpen && (
          <m.div
            initial={reduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0 }}
            transition={{ duration: reduced ? 0 : 0.16 }}
            className="fixed inset-0 z-50 flex bg-black/60 md:hidden"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setMobileDrawerOpen(false);
            }}
          >
            <m.aside
              role="dialog"
              aria-modal="true"
              aria-label="Mobile navigation menu"
              initial={reduced ? false : { x: -240 }}
              animate={{ x: 0 }}
              exit={reduced ? { opacity: 0 } : { x: -240 }}
              transition={{ duration: reduced ? 0 : 0.2, ease: "easeOut" }}
              className="flex h-full w-[240px] flex-col justify-between border-r border-[var(--border-subtle)] bg-[#090E1E] p-4"
            >
              <div className="space-y-5 overflow-y-auto">
                <div className="flex items-center justify-between">
                  <Link
                    href="/dashboard"
                    className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]"
                  >
                    <ShieldCheck
                      size={18}
                      strokeWidth={1.75}
                      aria-hidden="true"
                      className="text-[var(--accent-teal)]"
                    />
                    <span>TrustVault</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => setMobileDrawerOpen(false)}
                    aria-label="Close side menu"
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-panel)] text-[var(--text-secondary)]"
                  >
                    <X size={16} strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </div>

                <nav aria-label="Mobile drawer navigation" className="space-y-2">
                  {navItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        aria-current={item.active ? "page" : undefined}
                        className={`flex h-10 items-center gap-3 rounded-full border px-3 text-xs font-medium transition ${
                          item.active
                            ? "border-[var(--accent-teal)]/70 bg-[var(--accent-teal-dim)] text-[var(--accent-teal)]"
                            : "border-transparent text-[var(--text-secondary)] hover:border-[var(--border-subtle)] hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        <Icon size={17} strokeWidth={1.75} aria-hidden="true" />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    );
                  })}
                </nav>
              </div>

              <form action={signOutAction} className="pt-4">
                <button
                  type="submit"
                  className="dash-pill w-full justify-start gap-3 text-xs text-[var(--accent-red)]"
                >
                  <LogOut size={16} strokeWidth={1.75} aria-hidden="true" />
                  <span>Sign out</span>
                </button>
              </form>
            </m.aside>
          </m.div>
        )}
      </AnimatePresence>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col pb-20 md:pb-0">
        <header className="flex h-14 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[#090E1E]/80 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open side menu"
              aria-expanded={mobileDrawerOpen}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-panel)] text-[var(--text-primary)] md:hidden"
            >
              <Menu size={16} strokeWidth={1.75} aria-hidden="true" />
            </button>
            <Link
              href="/dashboard"
              className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)] md:hidden"
            >
              <ShieldCheck
                size={18}
                strokeWidth={1.75}
                aria-hidden="true"
                className="text-[var(--accent-teal)]"
              />
              <span>TrustVault</span>
            </Link>
            <span className="hidden text-xs font-medium text-[var(--text-muted)] md:inline">
              TrustVault Security Console
            </span>
          </div>

          <div className="flex min-w-0 items-center gap-3">
            <span
              title={userEmail}
              className="max-w-[140px] truncate text-xs font-medium text-[var(--text-secondary)] sm:max-w-[240px]"
            >
              {displayName}
            </span>
            <span className="hidden rounded-full border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)] sm:inline-flex">
              {userRole === "admin" ? "Admin" : "Owner"}
            </span>
            <form action={signOutAction} className="md:hidden">
              <button
                type="submit"
                aria-label="Sign out"
                className="dash-pill px-3 py-1 text-xs"
              >
                <LogOut size={14} strokeWidth={1.75} aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </form>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1340px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 flex h-16 items-center justify-around border-t border-[var(--border-subtle)] bg-[#090E1E]/95 px-2 md:hidden"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-label={item.label}
              aria-current={item.active ? "page" : undefined}
              className={`flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 text-[11px] font-medium transition ${
                item.active
                  ? "text-[var(--accent-teal)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
              <span className="max-w-[64px] truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
