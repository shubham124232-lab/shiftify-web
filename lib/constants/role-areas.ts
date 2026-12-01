// Participant, independent Support Worker and Plan Manager workspaces (client demos, 5 Nov 2026).
// Same shell as the Provider workspace: a post action, a short "Workspace" menu, a collapsible
// "Account & tools" group, and segmented tabs under each page heading for an area's secondary screens.
import type { ProviderArea, ProviderAreaTab } from "@/lib/constants/provider-areas";

export type WorkspaceRole = "PARTICIPANT" | "SUPPORT_WORKER" | "PLAN_MANAGER";

export interface RoleWorkspace {
  /** Breadcrumb prefix, e.g. "Participant / My Requests". */
  crumb: string;
  /** Profile-menu subtitle. */
  subtitle: string;
  post?: { label: string; href: string };
  /** Small outlined link above the post button (demo: "◇ Worker Checks" / "◇ Documents & Checks"). */
  checks?: { label: string; href: string };
  areas: ProviderArea[];
  /** Profile dropdown under the initials. */
  menu: { href: string; label: string }[];
  footer: string;
}

const area = (key: string, label: string, href: string, routes: string[], tabs: ProviderAreaTab[] = [], account = false): ProviderArea =>
  ({ key, label, href, routes, tabs, account });

export const ROLE_WORKSPACES: Record<WorkspaceRole, RoleWorkspace> = {
  PARTICIPANT: {
    crumb: "Participant",
    subtitle: "Participant workspace",
    post: { label: "Post support request", href: "/jobs/post" },
    checks: { label: "Worker Checks", href: "/worker-checks" },
    footer: "Finding support and posting requests are free for participants. Service agreements and payments are arranged directly.",
    // Participant demo profile menu.
    menu: [
      { href: "/profile", label: "Profile & preferences" },
      { href: "/settings", label: "Settings" },
      { href: "/help-safety", label: "Help & safety" },
    ],
    // Participant demo: a flat menu with no tabs, then "Account & tools" listing each page on its own.
    // Pages the demo doesn't list (Coordinator connections, Help requests) keep their routes but have no menu entry.
    areas: [
      area("dashboard", "My Dashboard", "/dashboard/participant", ["/dashboard/participant"]),
      area("shiftboard", "Live Shiftboard", "/live-dashboard", ["/live-dashboard"]),
      area("requests", "My Requests", "/jobs/my", ["/jobs/my", "/jobs/post"]),
      area("drafts", "Draft Requests", "/participant/drafts", ["/participant/drafts"]),
      area("find", "Find Support", "/participant/find-support", ["/participant/find-support", "/workers/available", "/coordinators/available"]),
      area("connections", "Connections", "/participant/connections", ["/participant/connections"]),
      area("support", "My Support", "/participant/support", ["/participant/support"]),
      area("calendar", "Calendar", "/calendar", ["/calendar"]),
      area("messages", "Messages", "/messages", ["/messages"]),
      area("team", "My Support Team", "/participant/support-team", ["/participant/support-team", "/coordinator-connections"]),
      area("profile", "Profile & preferences", "/profile", ["/profile"], [], true),
      area("saved", "Saved professionals", "/saved-professionals", ["/saved-professionals"], [], true),
      area("history", "Support history", "/participant/history", ["/participant/history"], [], true),
      area("documents", "Documents & notes", "/documents", ["/documents"], [], true),
      area("notifications", "Notifications", "/notifications", ["/notifications"], [], true),
      area("settings", "Settings", "/settings", ["/settings"], [], true),
      area("help", "Help & safety", "/help-safety", ["/help-safety", "/provider/help"], [], true),
    ],
  },
  SUPPORT_WORKER: {
    crumb: "Independent Support Worker",
    subtitle: "Independent Support Worker",
    checks: { label: "Documents & Checks", href: "/documents" },
    footer: "Shiftify connects people. Support invoicing and payment happen directly between the parties.",
    menu: [
      { href: "/profile", label: "My profile" },
      { href: "/documents", label: "Documents & Checks" },
      { href: "/subscription", label: "Membership and billing" },
      { href: "/settings", label: "Settings" },
      { href: "/provider/help", label: "Help and Tickets" },
    ],
    areas: [
      area("dashboard", "My Dashboard", "/dashboard/worker", ["/dashboard/worker"]),
      area("shiftboard", "Live Shiftboard", "/live-dashboard", ["/live-dashboard"]),
      area("matches", "My Matches", "/jobs", ["/jobs/alerts", "/jobs", "/worker/nearby", "/worker/action-guide"], [
        { label: "Matches", href: "/jobs" },
        { label: "Nearby map", href: "/worker/nearby" },
        { label: "Saved searches", href: "/jobs/alerts" },
      ]),
      area("connections", "Connections", "/connections/my", ["/connections/my", "/job-invites", "/connect-invites"], [
        { label: "Connections", href: "/connections/my" },
        { label: "Invitations", href: "/job-invites" },
      ]),
      area("support", "My Support", "/my-support", ["/my-support", "/worker/support-history", "/worker/reviews"], [
        { label: "Current support", href: "/my-support" },
        { label: "History", href: "/worker/support-history" },
        { label: "Feedback", href: "/worker/reviews" },
      ]),
      // Support Worker demo: My Schedule and Available Now tabs. The earlier /availability page keeps its route.
      area("availability", "Availability", "/worker/schedule", ["/worker/schedule", "/worker/available-now", "/availability"], [
        { label: "My Schedule", href: "/worker/schedule" },
        { label: "Available Now", href: "/worker/available-now" },
      ]),
      area("calendar", "Calendar", "/calendar", ["/calendar"]),
      area("messages", "Messages", "/messages", ["/messages"]),
      area("profile", "Profile & Documents", "/profile", ["/profile", "/documents", "/worker-checks", "/worker/profile-preview"], [
        { label: "My profile", href: "/profile" },
        { label: "Documents & Checks", href: "/documents" },
        { label: "Public preview", href: "/worker/profile-preview" },
      ], true),
      area("membership", "Membership & Rewards", "/subscription", ["/subscription", "/payment", "/refer-and-earn"], [
        { label: "Membership", href: "/subscription" },
        { label: "Refer & Earn", href: "/refer-and-earn" },
      ], true),
      area("settings", "Help & Settings", "/settings", ["/settings", "/notifications", "/worker/sms-preferences", "/help-safety", "/blocked-users", "/provider/help"], [
        { label: "Settings", href: "/settings" },
        { label: "Alerts", href: "/notifications" },
        { label: "SMS preferences", href: "/worker/sms-preferences" },
        { label: "Help & Tickets", href: "/provider/help" },
        { label: "Safety", href: "/help-safety" },
      ], true),
    ],
  },
  PLAN_MANAGER: {
    crumb: "Plan Manager",
    subtitle: "Plan Manager",
    post: { label: "Post Referral Request", href: "/referrals/post" },
    checks: { label: "Worker Documents", href: "/worker-checks" },
    footer: "Authorised referrals and connections. Service agreements and payments stay with the parties.",
    menu: [
      { href: "/profile", label: "My profile" },
      { href: "/pm/templates", label: "Documents and templates" },
      { href: "/subscription", label: "Membership and billing" },
      { href: "/pm/team", label: "Organisation and team" },
      { href: "/settings", label: "Settings" },
      { href: "/provider/help", label: "Help & Tickets" },
    ],
    areas: [
      area("dashboard", "My Dashboard", "/dashboard/plan-manager", ["/dashboard/plan-manager"]),
      area("shiftboard", "Live Shiftboard", "/live-dashboard", ["/live-dashboard"]),
      area("cases", "Participant Cases", "/pm/cases", ["/pm/cases"]),
      area("referrals", "Referrals", "/referrals", ["/referrals", "/pm/referrals", "/pm/responses", "/pm/gaps"], [
        { label: "Active referrals", href: "/referrals" },
        { label: "Service gaps", href: "/pm/gaps" },
        { label: "Responses", href: "/pm/responses" },
        { label: "Post referral", href: "/referrals/post" },
      ]),
      area("connections", "Connections", "/pm/handoffs", ["/pm/handoffs", "/pm/checklist", "/connections"], [
        // Plan Manager demo tabs. "Participant links" is not in the demo; its page still works at /connections but has no tab.
        { label: "Connections", href: "/pm/handoffs" },
        { label: "Post-connection checklist", href: "/pm/checklist" },
      ]),
      area("network", "Professional Network", "/workers/available", ["/workers/available", "/saved-professionals", "/load-board", "/jobs/alerts"], [
        { label: "Find professionals", href: "/workers/available" },
        { label: "Saved network", href: "/saved-professionals" },
        { label: "Shared requests", href: "/load-board" },
        { label: "Saved searches", href: "/jobs/alerts" },
      ]),
      area("calendar", "Follow-up Calendar", "/pm/follow-ups", ["/pm/follow-ups", "/calendar"]),
      area("messages", "Messages", "/messages", ["/messages"]),
      area("organisation", "Organisation", "/profile", ["/profile", "/pm/team", "/pm/templates", "/pm/report", "/documents", "/reports"], [
        { label: "Organisation profile", href: "/profile" },
        { label: "Team & access", href: "/pm/team" },
        { label: "Documents & templates", href: "/pm/templates" },
        { label: "Reports", href: "/pm/report" },
      ], true),
      area("billing", "Membership", "/subscription", ["/subscription", "/payment"], [], true),
      area("settings", "Help & Settings", "/settings", ["/settings", "/notifications", "/help-safety", "/provider/help"], [
        { label: "Settings", href: "/settings" },
        { label: "Notifications", href: "/notifications" },
        { label: "Help & Tickets", href: "/provider/help" },
      ], true),
    ],
  },
};

export function isWorkspaceRole(role?: string | null, managed = false): role is WorkspaceRole {
  if (role === "SUPPORT_WORKER") return !managed;
  return role === "PARTICIPANT" || role === "PLAN_MANAGER";
}

/** Area that owns a path for a role (most specific route prefix wins). */
export function roleAreaFor(role: WorkspaceRole, pathname: string): ProviderArea | undefined {
  let best: { a: ProviderArea; len: number } | undefined;
  for (const a of ROLE_WORKSPACES[role].areas) {
    for (const r of a.routes) {
      if ((pathname === r || pathname.startsWith(r + "/")) && (!best || r.length > best.len)) best = { a, len: r.length };
    }
  }
  return best?.a;
}

export function activeRoleTab(a: ProviderArea, pathname: string): string | undefined {
  let best: ProviderAreaTab | undefined;
  for (const t of a.tabs) {
    if ((pathname === t.href || pathname.startsWith(t.href + "/")) && (!best || t.href.length > best.href.length)) best = t;
  }
  return best?.href;
}
