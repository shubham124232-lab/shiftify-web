"use client";

import { PmParticipantSwitcher } from "@/components/pm/PmParticipantSwitcher";
import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { ProviderAreaTabs } from "@/components/provider/ProviderAreaTabs";
import { ROLE_WORKSPACES, isWorkspaceRole, roleAreaFor } from "@/lib/constants/role-areas";

interface PageHeaderProps {
  title: string;
  description?: string;
  actions?: ReactNode;
  crumb?: string; // Provider breadcrumb header (no white band)
}

export function PageHeader({ title, description, actions, crumb }: PageHeaderProps) {
  const { user } = useAuth();
  const pathname = usePathname() ?? "";
  // Participant / independent Support Worker / Plan Manager workspaces: demo page head with breadcrumb and area tabs.
  if (isWorkspaceRole(user?.activeRole, user?.accountType === "MANAGED")) {
    const ws = ROLE_WORKSPACES[user!.activeRole as keyof typeof ROLE_WORKSPACES];
    const areaLabel = roleAreaFor(user!.activeRole as keyof typeof ROLE_WORKSPACES, pathname)?.label;
    return (
      <div className="ws-page pt-6">
        <p className="m-0 mb-3 text-xs text-[#9095a0]">{crumb ?? `${ws.crumb} / ${areaLabel && areaLabel !== title ? `${areaLabel} / ` : ""}${title}`}</p>
        <div className="pd-page-head">
          <div className="min-w-0">
            <h1>{title}</h1>
            {description ? <p className="m-0 mt-2 max-w-[760px] text-sm text-[#69707e]">{description}</p> : null}
          </div>
          {actions || user?.activeRole === "PLAN_MANAGER" ? <div className="flex flex-wrap items-center justify-end gap-2 pt-0.5">{user?.activeRole === "PLAN_MANAGER" && <PmParticipantSwitcher />}{actions}</div> : null}
          <ProviderAreaTabs />
        </div>
      </div>
    );
  }
  if (crumb) {
    return (
      <div className="px-8 pt-6">
        <p className="m-0 mb-4 text-xs text-[#9095a0]">{crumb}</p>
        <div className="mb-6 flex flex-wrap items-start justify-between gap-6">
          <div className="min-w-0">
            <h1 className="m-0 text-[28px] font-extrabold leading-tight tracking-[-0.5px] text-slate-900">{title}</h1>
            {description ? <p className="m-0 mt-2 max-w-[760px] text-sm text-[#69707e]">{description}</p> : null}
          </div>
          {actions ? <div className="flex flex-wrap items-center justify-end gap-2 pt-0.5">{actions}</div> : null}
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-start justify-between gap-4 border-b border-slate-200 bg-white px-6 py-6 md:flex-row md:items-center">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
        {description ? <p className="mt-1 text-sm text-slate-500">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
