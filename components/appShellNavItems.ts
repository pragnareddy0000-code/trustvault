import {
  ClipboardList,
  FolderOpen,
  LayoutDashboard,
  UserRound,
  UsersRound,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  active: boolean;
}

export function buildNavItems(pathname: string): NavItem[] {
  return [
    {
      href: "/dashboard",
      label: "Overview",
      icon: LayoutDashboard,
      active: pathname === "/dashboard",
    },
    {
      href: "/dashboard/my-documents",
      label: "My Documents",
      icon: FolderOpen,
      active:
        pathname.startsWith("/dashboard/my-documents") ||
        pathname.startsWith("/dashboard/documents/"),
    },
    {
      href: "/dashboard/shared-with-me",
      label: "Shared With Me",
      icon: UsersRound,
      active: pathname.startsWith("/dashboard/shared-with-me"),
    },
    {
      href: "/dashboard/audit",
      label: "Audit Logs",
      icon: ClipboardList,
      active: pathname.startsWith("/dashboard/audit"),
    },
    {
      href: "/dashboard/profile",
      label: "Profile",
      icon: UserRound,
      active: pathname.startsWith("/dashboard/profile"),
    },
  ];
}

export function getDashboardBreadcrumb(pathname: string): {
  section: string;
  pageTitle: string;
} {
  if (pathname === "/dashboard") {
    return { section: "Workspace", pageTitle: "Vault Overview" };
  }
  if (pathname.startsWith("/dashboard/my-documents")) {
    return { section: "Documents", pageTitle: "My Documents" };
  }
  if (pathname.startsWith("/dashboard/documents/")) {
    return { section: "Documents", pageTitle: "Document Details" };
  }
  if (pathname.startsWith("/dashboard/shared-with-me")) {
    return { section: "Documents", pageTitle: "Shared With Me" };
  }
  if (pathname.startsWith("/dashboard/audit")) {
    return { section: "Security", pageTitle: "Audit Logs" };
  }
  if (pathname.startsWith("/dashboard/profile")) {
    return { section: "Account", pageTitle: "Profile & Settings" };
  }
  return { section: "Workspace", pageTitle: "TrustVault" };
}
