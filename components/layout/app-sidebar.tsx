"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { MESSAGING_ENABLED } from "@/lib/feature-flags";
import {
  LayoutDashboard, ClipboardList, FilePlus, Search, Briefcase,
  Users, MessageSquare, UserCheck, BarChart2, Bell, User,
  ChevronLeft, ChevronRight, FileText, Calendar, Link2, Receipt, Menu, X,
  CreditCard, Building2, Home, Star, ShieldCheck, Inbox,
  Radio, CalendarDays, Handshake, Bookmark, Target, CheckCircle2, GitBranch,
  Layers, Settings, Megaphone, BarChart3, UserCog, FolderOpen, Zap, Plus, Clock, Heart, LifeBuoy, Gift,
  LayoutGrid, MessageCircle, Sun, Send, CircleHelp, Map as MapIcon,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useSessionCap } from "@/components/provider/ProviderIdentity";
import { cn } from "@/lib/utils";
import { ROLE_DASHBOARD_PATHS } from "@/lib/constants/roles";
import type { UserRole } from "@/lib/types";
import { PROVIDER_AREAS, providerAreaFor, type ProviderArea } from "@/lib/constants/provider-areas";
import { ROLE_WORKSPACES, isWorkspaceRole, roleAreaFor, type WorkspaceRole } from "@/lib/constants/role-areas";
import { WORKER_EXTRAS } from "@/lib/feature-flags";

interface NavItem { href: string; label: string; icon: LucideIcon; glyph?: string; areaKey?: string; }

interface NavGroup { title: string; items: NavItem[]; }

// `groups` (when present) is rendered with headings instead of the flat main/account lists.
interface RoleNav { main: NavItem[]; account: NavItem[]; groups?: NavGroup[]; }

// Icons follow the demo's line set: grid, bolt, briefcase, users, search, home, calendar, message, building, card, help.
const PROVIDER_AREA_ICONS: Record<string, LucideIcon> = {
  dashboard: LayoutGrid, shiftboard: Zap, staffing: Briefcase, participants: FolderOpen, team: Users, opportunities: Search,
  services: Home, calendar: Calendar, messages: MessageCircle, organisation: Building2, billing: CreditCard, help: CircleHelp,
};

const NOTIFICATIONS: NavItem = { href: "/notifications", label: "Notifications", icon: Bell };

// Participant / independent Support Worker / Plan Manager workspace areas (client demos, 5 Nov 2026).
const ROLE_AREA_ICONS: Record<string, LucideIcon> = {
  dashboard: LayoutGrid, shiftboard: Zap, requests: ClipboardList, drafts: FileText, find: Search, connections: Link2,
  support: ShieldCheck, calendar: Calendar, messages: MessageCircle, team: Users, matches: Search, availability: Clock,
  cases: FolderOpen, referrals: ClipboardList, network: Handshake, profile: User, settings: Settings, help: CircleHelp,
  membership: CreditCard, organisation: Building2, billing: CreditCard,
  saved: Star, history: ClipboardList, documents: FileText, notifications: Bell,
};
function roleWorkspaceNav(role: WorkspaceRole): RoleNav {
  const toItem = (a: ProviderArea): NavItem => ({ href: a.href, label: a.label, icon: ROLE_AREA_ICONS[a.key] ?? LayoutGrid, areaKey: a.key });
  const areas = ROLE_WORKSPACES[role].areas;
  return { main: areas.filter((a) => !a.account).map(toItem), account: areas.filter((a) => a.account).map(toItem) };
}

// Role-specific navigation. Each role's menu follows its own latest journey document:
//   Support Worker      → SW v3.0 (31 Jul)       — "Navigation" table
//   Support Coordinator → SC Revised (31 Jul)    — "Recommended dashboard navigation"
//   Provider            → Provider journey PR-D04 (13 Aug)
//   Participant         → unchanged (no documented menu to follow)
// Pages that exist today but are not in a role's documented menu are kept after the
// documented items, unchanged — what to do with them is an open product decision.
function navForRole(role: string, managed = false): RoleNav {
  if (isWorkspaceRole(role, managed)) return roleWorkspaceNav(role);
  const dashHref = ROLE_DASHBOARD_PATHS[role as UserRole] ?? "/admin";
  const dash: NavItem = { href: dashHref, label: "Dashboard", icon: LayoutDashboard };
  const defaultAccount: NavItem[] = [
    { href: "/profile",       label: "My Profile",    icon: User },
    { href: "/subscription",  label: "Subscription",  icon: CreditCard },
    NOTIFICATIONS,
  ];
  switch (role) {
    case "PARTICIPANT":
      return {
        main: [
          dash,
          { href: "/jobs/my",      label: "My Requests",    icon: ClipboardList },
          { href: "/jobs/post",    label: "Post Request",   icon: FilePlus },
          { href: "/live-dashboard", label: "Live Dashboard", icon: Search },
          { href: "/workers/available", label: "Browse Workers", icon: Search },
          { href: "/coordinators/available", label: "Browse Coordinators", icon: UserCheck },
          { href: "/coordinator-connections", label: "Coordinator Connections", icon: Link2 },
          { href: "/saved-professionals", label: "Saved",       icon: Star },
          { href: "/documents",    label: "Documents",      icon: FileText },
          { href: "/messages",     label: "Messages",       icon: MessageSquare },
        ],
        account: defaultAccount,
      };
    case "SUPPORT_WORKER":
      // Pricing V2 §4.4 — a Provider-managed Team Member sees only personal offers,
      // assignments, calendar and assignment messages: no Live Shift Board, billing or Provider tools.
      if (managed) {
        return {
          // Support Worker demo (Provider-managed workspace): personal offers, assignments, calendar, assignment
          // messages, then Settings & help. Availability and Help & Safety stay behind WORKER_EXTRAS.managedExtraMenu.
          main: [
            dash,
            { href: "/job-invites",  label: "Personal offers",     icon: Bell },
            { href: "/my-support",   label: "My assignments",      icon: Briefcase },
            { href: "/calendar",     label: "Calendar",            icon: Calendar },
            { href: "/messages",     label: "Assignment messages", icon: MessageSquare },
            ...(WORKER_EXTRAS.managedExtraMenu ? [
              { href: "/availability", label: "Availability",  icon: Calendar },
              { href: "/help-safety",  label: "Help & Safety", icon: ShieldCheck },
            ] : []),
          ],
          account: [{ href: "/settings", label: "Settings & help", icon: Settings }],
        };
      }
      return {
        main: [
          dash,
          // SW Journey §4 navigation — exactly these ten items. Live Dashboard, My Jobs and Invoices
          // are reached from the dashboard quick actions instead of the menu.
          { href: "/jobs",            label: "Find Work",           icon: Search },
          { href: "/job-invites",     label: "Invitations",         icon: Bell },
          { href: "/connections/my",  label: "My Connections",      icon: Link2 },
          { href: "/availability",    label: "Availability",        icon: Calendar },
          { href: "/my-support",      label: "My Support",          icon: Briefcase },
          { href: "/messages",        label: "Messages",            icon: MessageSquare },
          { href: "/profile",         label: "Profile & Documents", icon: User },
          { href: "/subscription",    label: "Membership",          icon: CreditCard },
          { href: "/help-safety",     label: "Help & Safety",       icon: ShieldCheck },
        ],
        account: [NOTIFICATIONS],
      };
    case "PROVIDER": {
      // Approved Provider demo (27 Oct): eight workspace areas, then a collapsible "Account & tools"
      // group. Each area's secondary screens are tabs under the page heading (ProviderAreaTabs).
      const toItem = (a: ProviderArea): NavItem => ({ href: a.href, label: a.label, icon: PROVIDER_AREA_ICONS[a.key] ?? LayoutGrid, areaKey: a.key });
      return {
        main: PROVIDER_AREAS.filter((a) => !a.account).map(toItem),
        account: PROVIDER_AREAS.filter((a) => a.account).map(toItem),
      };
    }
    case "COORDINATOR":
      // Support Coordinator workspace (approved SC demo): flat menu, then account pages.
      return {
        main: [
          { ...dash, icon: Home },
          { href: "/live-dashboard",       label: "Live Shiftboard ↗",         icon: MapIcon },
          { href: "/participants",         label: "Participants",              icon: Users },
          { href: "/jobs/my",              label: "Requests & Responses",      icon: ClipboardList },
          { href: "/find",                 label: "Find Support",              icon: Search },
          { href: "/upcoming-support",     label: "Confirmed Support",         icon: ShieldCheck },
          { href: "/calendar",             label: "Calendar",                  icon: Calendar },
          { href: "/messages",             label: "Messages",                  icon: MessageSquare },
          { href: "/refer-and-earn",       label: "Refer & Earn",              icon: Gift },
        ],
        // "Account & tools" — a collapsible text-only group. Saved Workers & Providers lives under Find Support's tabs.
        account: [
          { href: "/profile",              label: "Profile & enquiries",       icon: User },
          { href: "/organisation-team",    label: "Organisation & team",       icon: Building2 },
          { href: "/documents",            label: "Documents",                 icon: FileText },
          { href: "/reports",              label: "Reports",                   icon: BarChart2 },
          { href: "/subscription",         label: "Subscription & billing",    icon: CreditCard },
          { href: "/add-ons",              label: "Add-ons",                   icon: Plus },
          { href: "/shift-blast",          label: "Shift Blast SMS",           icon: Send },
          { href: "/action-history",       label: "Free action history",       icon: Clock },
          { href: "/notifications",        label: "Notifications",             icon: Bell },
          { href: "/help-safety",          label: "Help & tickets",            icon: LifeBuoy },
          { href: "/settings",             label: "Settings",                  icon: Settings },
        ],
      };
    case "PLAN_MANAGER":
      return {
        main: [
          dash,
          { href: "/load-board",   label: "Load Board",     icon: Search },
          { href: "/live-dashboard", label: "Live Dashboard", icon: Search },
          { href: "/referrals",    label: "My Referrals",   icon: ClipboardList },
          { href: "/connections",  label: "Connections",    icon: Link2 },
          { href: "/workers/available", label: "Browse Workers", icon: Search },
          { href: "/saved-professionals", label: "Saved",   icon: Star },
          { href: "/invoices",     label: "Invoices",       icon: Receipt },
          { href: "/documents",    label: "Documents",      icon: FileText },
          { href: "/messages",     label: "Messages",       icon: MessageSquare },
        ],
        account: defaultAccount,
      };
    default:
      return { main: [dash], account: defaultAccount };
  }
}

const SIDEBAR_KEY = "shiftify_sidebar_collapsed";

export function AppSidebar() {
  const { user } = useAuth();
  const pathname = usePathname();

  const [collapsedPref, setCollapsed] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem(SIDEBAR_KEY) === "true";
  });
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    localStorage.setItem(SIDEBAR_KEY, String(collapsedPref));
  }, [collapsedPref]);

  // Close drawer on route change
  useEffect(() => { setMobileOpen(false); }, [pathname]);

  // The job page reports whether the open request is the viewer's own (see jobs/[id]/page.tsx).
  const [ownJob, setOwnJob] = useState<{ id: string; owner: boolean } | null>(null);
  useEffect(() => {
    const h = (e: Event) => setOwnJob((e as CustomEvent<{ id: string; owner: boolean }>).detail);
    window.addEventListener("shiftify:job-owner", h);
    return () => window.removeEventListener("shiftify:job-owner", h);
  }, []);

  const isProvider = user?.activeRole === "PROVIDER";
  // Intake, Workforce and Read-only presets have no message access (server returns 403), so hide the link.
  const canReadMessages = useSessionCap(user?.id, user?.activeRole as string | undefined, "MR");
  const isCoordinator = user?.activeRole === "COORDINATOR";
  const wsRole: WorkspaceRole | null = isWorkspaceRole(user?.activeRole, user?.accountType === "MANAGED") ? (user!.activeRole as WorkspaceRole) : null;
  // Demo: "Account & tools" stays collapsed unless one of its pages is showing.
  const coordAccountOpen = ["/profile", "/organisation-team", "/documents", "/reports", "/subscription", "/add-ons", "/shift-blast", "/action-history", "/notifications", "/help-safety", "/settings"].some((p) => (pathname ?? "").startsWith(p));
  // Provider and Coordinator workspaces share the flat demo menu style.
  const isWorkspace = isProvider || isCoordinator || !!wsRole;
  // The workspace menus are always expanded (demo shell has no collapse control).
  const collapsed = isWorkspace ? false : collapsedPref;

  if (!user) return null;

  const nav = navForRole(user.activeRole as string, user.accountType === "MANAGED");
  const items = nav.main;

  // `compact`: the coordinator "Account & tools" rows — 12px text, no icon, indented.
  function NavLink({ item, onClick, compact = false }: { item: NavItem; onClick?: () => void; compact?: boolean }) {
    if ((!MESSAGING_ENABLED || !canReadMessages) && item.href.startsWith("/messages")) return null;
    if (compact) {
      const active = pathname === item.href || !!pathname?.startsWith(item.href + "/");
      return (
        <li>
          <Link
            href={item.href}
            onClick={onClick}
            className={cn(
              "my-0.5 flex min-h-[35px] items-center rounded-lg py-2.5 pl-[25px] pr-3 text-xs",
              active ? "bg-[#fff0f5] font-bold text-[#c91355]" : "font-medium text-[#555a68] hover:bg-[#f8f8fa]",
            )}
          >
            {item.label}
          </Link>
        </li>
      );
    }
    const Icon = item.icon;
    // Only the most specific matching item is highlighted, so /jobs/my does not also light up /jobs.
    const jobId = pathname?.match(/^\/jobs\/([0-9a-f-]{36})$/i)?.[1];
    const viewingOwnJob = !!jobId && ownJob?.id === jobId && ownJob.owner;
    const matchesPath = (href: string) => (viewingOwnJob && href === "/jobs/my")
      || pathname === href || (href !== "/" && !!pathname?.startsWith(href + "/"));
    const providerArea = isProvider ? providerAreaFor(pathname ?? "", viewingOwnJob)?.key
      : wsRole ? (viewingOwnJob && wsRole !== "SUPPORT_WORKER" ? (wsRole === "PLAN_MANAGER" ? "referrals" : "requests") : roleAreaFor(wsRole, pathname ?? "")?.key)
      : undefined;
    const isActive = item.areaKey ? item.areaKey === providerArea
      : (viewingOwnJob ? item.href === "/jobs/my" || (matchesPath(item.href) && item.href !== "/jobs") : matchesPath(item.href))
        && ![...nav.main, ...nav.account].some((o) => o.href.length > item.href.length && matchesPath(o.href));
    return (
      <li>
        <Link
          href={item.href}
          title={collapsed ? item.label : undefined}
          onClick={onClick}
          className={cn(
            "group relative flex items-center px-3 py-2.5 text-sm transition-all duration-150",
            isWorkspace ? "min-h-[44px] gap-[11px] rounded-lg" : "gap-3 rounded-xl font-medium",
            (isProvider || wsRole) && "my-0.5 text-xs leading-[18px]",
            isActive
              ? isWorkspace
                ? "bg-[#fff0f5] font-bold text-[#c91355]"
                : "bg-gradient-to-r from-brand-600 to-brand-700 text-white shadow-md shadow-brand-600/25"
              : isWorkspace
                ? "font-medium text-[#555a68] hover:bg-slate-50 hover:text-slate-900"
                : "text-slate-600 hover:translate-x-0.5 hover:bg-slate-50 hover:text-slate-900",
          )}
        >
          {item.glyph ? (
            <span className="grid h-[18px] w-[18px] shrink-0 place-items-center text-base leading-none">{item.glyph}</span>
          ) : (
          <Icon strokeWidth={isProvider || wsRole ? 1.7 : undefined} className={cn(
            "h-[18px] w-[18px] shrink-0 transition-colors",
            isActive ? (isWorkspace ? "text-[#c91355]" : "text-white") : isWorkspace ? "text-[#555a68]" : "text-slate-400 group-hover:text-brand-600",
          )} />
          )}
          {!collapsed && <span className={cn(isWorkspace ? "whitespace-nowrap" : "tracking-tight truncate")}>{item.label}</span>}
        </Link>
      </li>
    );
  }

  function SidebarContents({ mobile = false }: { mobile?: boolean }) {
    return (
      <>
        {(!isWorkspace || mobile) && <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-100 px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {(!collapsed || mobile)
              ? <img src="/images/logo-wordmark.png" alt="Shiftify" className="h-6 w-auto shrink-0" />
              : <img src="/images/logo-mark.png" alt="Shiftify" className="h-9 w-auto shrink-0" />}
          </div>
          {mobile ? (
            <button type="button" onClick={() => setMobileOpen(false)} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100">
              <X className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCollapsed(c => !c)}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-400 transition-colors hover:border-brand-200 hover:bg-brand-50 hover:text-brand-600"
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {collapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
            </button>
          )}
        </div>}
        {isProvider ? <ProviderMenu mobile={mobile} /> : wsRole ? <RoleWorkspaceMenu role={wsRole} mobile={mobile} /> : (
        <nav className={cn("flex flex-1 flex-col justify-between overflow-y-auto", isWorkspace ? "px-3 pb-4 pt-6" : "p-3")}>
          {isCoordinator && (
            // Worker Documents sits at the top of the SC menu, above the post action.
            <Link
              href="/worker-checks"
              onClick={mobile ? () => setMobileOpen(false) : undefined}
              className={cn("mb-2 flex min-h-[36px] items-center gap-2 rounded-lg border px-3.5 py-[8px] text-[13px] font-semibold",
                pathname?.startsWith("/worker-checks") ? "border-[#c91355] bg-[#fff0f5] text-[#c91355]" : "border-[#e4e6ed] text-[#17181d] hover:border-[#c91355]")}
            >
              <span aria-hidden="true">◇</span> Worker Documents
            </Link>
          )}
          {isCoordinator && (
            <Link
              href="/jobs/post"
              onClick={mobile ? () => setMobileOpen(false) : undefined}
              className="mb-5 flex min-h-[38px] items-center justify-center rounded-lg bg-[#c91355] px-3.5 py-[9px] text-[13px] font-semibold text-white hover:bg-[#a10e43]"
            >
              Post Support Request
            </Link>
          )}
          {nav.groups ? (
            <div className={isProvider ? "space-y-6" : "space-y-3"}>
              {nav.groups.map((g) => (
                <div key={g.title}>
                  {(!collapsed || mobile) ? (
                    <p className={cn("px-3 uppercase", isProvider ? "m-0 mb-2 text-xs font-semibold tracking-[1px] text-[#8a8d98]" : "pb-1 pt-1 text-[10px] font-semibold tracking-wider text-slate-400")}>{g.title}</p>
                  ) : (
                    <div className="mx-3 mb-1 border-t border-slate-100" />
                  )}
                  <ul className={isProvider ? "m-0 list-none space-y-0.5 p-0" : "space-y-1"}>
                    {g.items.map((item) => <NavLink key={item.href} item={item} onClick={mobile ? () => setMobileOpen(false) : undefined} />)}
                  </ul>
                </div>
              ))}
            </div>
          ) : (
          <div>
            {(!collapsed || mobile) && !isCoordinator && (
              <p className="px-3 pb-1.5 pt-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Menu</p>
            )}
            <ul className={isCoordinator ? "m-0 list-none space-y-0.5 p-0" : "space-y-1"}>
              {items.map(item => <NavLink key={item.href} item={item} onClick={mobile ? () => setMobileOpen(false) : undefined} />)}
            </ul>
          </div>
          )}
          {isCoordinator ? (
            <details key={String(coordAccountOpen)} className="sc-account-tools" open={coordAccountOpen}>
              <summary><Sun className="h-[18px] w-[18px]" strokeWidth={1.7} /> Account &amp; tools</summary>
              <ul className="m-0 list-none p-0">
                {nav.account.map(item => <NavLink key={item.href} item={item} compact onClick={mobile ? () => setMobileOpen(false) : undefined} />)}
              </ul>
            </details>
          ) : nav.account.length > 0 && (
          <div className="border-t border-slate-100 pt-3">
            {(!collapsed || mobile) && (
              <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Account</p>
            )}
            <ul className="space-y-1">
              {nav.account.map(item => <NavLink key={item.href} item={item} onClick={mobile ? () => setMobileOpen(false) : undefined} />)}
            </ul>
          </div>
          )}
          {isCoordinator && (
            <>
              <Link href="/help-safety" className="mx-3 my-5 block text-[11px] text-[#9a1746]">Understand each feature ↗</Link>
              <p className="m-0 border-t border-[#e4e6ed] px-3 pt-4 text-[11px] leading-relaxed text-slate-500">
                Shiftify connects people and services. Service agreements and payments are arranged directly.
              </p>
            </>
          )}
        </nav>
        )}
      </>
    );
  }

  // Provider menu (approved demo): Post a Shift, the Workspace areas, a collapsible
  // "Account & tools" group (open while one of its areas is showing) and the optional Shift Blast entry.
  function ProviderMenu({ mobile }: { mobile: boolean }) {
    const close = mobile ? () => setMobileOpen(false) : undefined;
    const accountOpen = !!providerAreaFor(pathname ?? "")?.account;
    return (
      <nav className="pd-side flex-1 overflow-y-auto px-3 pb-5 pt-6">
        {/* Provider demo: Worker Documents sits above Post a Shift, as in the Support Coordinator menu. */}
        <Link
          href="/worker-checks"
          onClick={close}
          className={cn("mb-2 flex min-h-[36px] items-center gap-2 rounded-lg border px-3.5 py-[8px] text-[13px] font-semibold",
            pathname?.startsWith("/worker-checks") ? "border-[#c91355] bg-[#fff0f5] text-[#c91355]" : "border-[#e4e6ed] text-[#17181d] hover:border-[#c91355]")}
        >
          <span aria-hidden="true">◇</span> Worker Documents
        </Link>
        <div className="pd-side-post">
          <Link href="/jobs/post" onClick={close} className="pd-btn pd-btn-primary w-full">
            <Plus strokeWidth={1.7} /> Post a Shift
          </Link>
        </div>
        <p className="pd-side-label">Workspace</p>
        <ul className="m-0 list-none p-0">
          {nav.main.map((item) => <NavLink key={item.href} item={item} onClick={close} />)}
        </ul>
        <details key={String(accountOpen)} className="pd-side-tools" open={accountOpen}>
          <summary><Sun strokeWidth={1.7} /> Account &amp; tools <span>⌄</span></summary>
          <ul className="m-0 list-none p-0">
            {nav.account.map((item) => <NavLink key={item.href} item={item} onClick={close} />)}
          </ul>
        </details>
        <div className="pd-side-extra">
          <Link href="/provider/shift-blast" onClick={close} className="pd-btn pd-btn-ghost">
            <Send strokeWidth={1.7} /> Shift Blast — SMS
          </Link>
          <small>Optional SMS reach</small>
        </div>
      </nav>
    );
  }

  // Participant / Support Worker / Plan Manager menu — same shell as the Provider workspace.
  function RoleWorkspaceMenu({ role, mobile }: { role: WorkspaceRole; mobile: boolean }) {
    const close = mobile ? () => setMobileOpen(false) : undefined;
    const ws = ROLE_WORKSPACES[role];
    const accountOpen = !!roleAreaFor(role, pathname ?? "")?.account;
    return (
      <nav className="pd-side flex-1 overflow-y-auto px-3 pb-5 pt-6">
        {ws.checks && (
          <Link href={ws.checks.href} onClick={close}
            className={cn("mb-2 flex min-h-[36px] items-center gap-2 rounded-lg border px-3.5 py-[8px] text-[13px] font-semibold",
              pathname?.startsWith(ws.checks.href) ? "border-[#c91355] bg-[#fff0f5] text-[#c91355]" : "border-[#e4e6ed] text-[#17181d] hover:border-[#c91355]")}>
            <span aria-hidden="true">◇</span> {ws.checks.label}
          </Link>
        )}
        {ws.post && (
          <div className="pd-side-post">
            <Link href={ws.post.href} onClick={close} className="pd-btn pd-btn-primary w-full">
              <Plus strokeWidth={1.7} /> {ws.post.label}
            </Link>
          </div>
        )}
        <p className="pd-side-label">Workspace</p>
        <ul className="m-0 list-none p-0">
          {nav.main.map((item) => <NavLink key={item.href + item.label} item={item} onClick={close} />)}
        </ul>
        <details key={String(accountOpen)} className="pd-side-tools" open={accountOpen}>
          <summary><Sun strokeWidth={1.7} /> Account &amp; tools <span>⌄</span></summary>
          <ul className="m-0 list-none p-0">
            {nav.account.map((item) => <NavLink key={item.href + item.label} item={item} onClick={close} />)}
          </ul>
        </details>
        {/* Support Worker demo: direct Help & Tickets and Refer & Earn entries below the menu. */}
        {role === "SUPPORT_WORKER" && (
          <>
            <p className="pd-side-label mt-4">Help</p>
            <ul className="m-0 list-none p-0">
              <NavLink item={{ href: "/provider/help", label: "Help & Tickets", icon: Sun, glyph: "⊕" }} onClick={close} />
              <NavLink item={{ href: "/refer-and-earn", label: "Refer & Earn", icon: Sun, glyph: "↗" }} onClick={close} />
            </ul>
          </>
        )}
        <p className="m-0 mt-5 border-t border-[#e4e6ed] px-3 pt-4 text-[11px] leading-relaxed text-slate-500">{ws.footer}</p>
      </nav>
    );
  }

  return (
    <>
      {/* Mobile hamburger button */}
      <button
        type="button"
        onClick={() => setMobileOpen(true)}
        className="md:hidden fixed top-4 left-4 z-40 flex h-9 w-9 items-center justify-center rounded-lg bg-white border border-slate-200 shadow-sm text-slate-600"
        aria-label="Open menu"
      >
        <Menu className="h-5 w-5" />
      </button>

      {/* Mobile drawer backdrop */}
      {mobileOpen && (
        <div
          className="md:hidden fixed inset-0 z-40 bg-black/40"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Mobile drawer */}
      <aside className={cn(
        "md:hidden fixed top-0 left-0 z-50 flex flex-col h-full w-64 bg-white border-r border-slate-200 transition-transform duration-200",
        mobileOpen ? "translate-x-0" : "-translate-x-full",
      )}>
        <SidebarContents mobile />
      </aside>

      <aside className={cn(
        "hidden md:flex flex-col shrink-0 bg-white transition-[width] duration-200 overflow-hidden",
        isProvider
          ? "w-64 border-r border-[#e4e6ed]"
          : isCoordinator
          ? "w-[234px] border-r border-[#e4e6ed]"
          : cn("border-r border-slate-200 shadow-[4px_0_24px_-12px_rgba(20,24,28,0.12)]", collapsed ? "w-16" : "w-56"),
      )}>
        <SidebarContents />
      </aside>
    </>
  );
}
