"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { activeProviderTab, providerAreaFor } from "@/lib/constants/provider-areas";
import { activeRoleTab, isWorkspaceRole, roleAreaFor } from "@/lib/constants/role-areas";
import { cn } from "@/lib/utils";

// Segmented tabs for the current Provider area (e.g. Staffing → My requests · Post a Shift · Offers & assignments).
// Placed inside `.pd-page-head`; CSS puts it on its own row under the title, description and actions.
// Renders nothing for other roles, or for areas with a single screen.
export function ProviderAreaTabs() {
  const { user } = useAuth();
  const pathname = usePathname() ?? "";
  // Also used by the Participant, independent Support Worker and Plan Manager workspaces (same shell).
  const ws = isWorkspaceRole(user?.activeRole, user?.accountType === "MANAGED") ? user!.activeRole : null;
  if (user?.activeRole !== "PROVIDER" && !ws) return null;
  const area = ws ? roleAreaFor(ws, pathname) : providerAreaFor(pathname);
  if (!area || area.tabs.length < 2) return null;
  const active = ws ? activeRoleTab(area, pathname) : activeProviderTab(area, pathname);
  return (
    <nav className="pd-area-tabs" aria-label={`${area.label} sections`}>
      {area.tabs.map((t) => (
        <Link key={t.href} href={t.href} className={cn(t.href === active && "active")} aria-current={t.href === active ? "page" : undefined}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
