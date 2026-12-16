"use client";

// Building blocks for the Support Coordinator workspace (flat cards, pink accent, DM-style
// headings). Every coordinator sidebar page is laid out with these so the pages match.

import Link from "next/link";
import { createContext, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ArrowRight, ChevronDown, Users } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { PageHeader } from "@/components/dashboard/page-header";
import { isWorkspaceRole } from "@/lib/constants/role-areas";
import { SCHEDULE_TBC_LABEL, isScheduleTbc } from "@/lib/schedule";

export const BORDER = "border-[#e4e6ed]";

// ── Participant view ─────────────────────────────────────────────────────────

/** `meta` is the second line in the participant switcher, e.g. "Parramatta · Connected". */
export interface WorkspaceParticipant { id: string; name: string; meta?: string; suburb?: string | null; state?: string | null }

interface ManagedRow { id: string; name: string; suburb?: string | null; state?: string | null }
interface ConnectionRow { status: string; participant: { id: string; name: string; defaultSuburb?: string | null; defaultState?: string | null } }

// Everyone this coordinator manages or is connected to (accepted or pending), de-duplicated.
export function useCoordinatorParticipants() {
  const [managed, setManaged] = useState<ManagedRow[]>([]);
  const [connections, setConnections] = useState<ConnectionRow[]>([]);
  useEffect(() => {
    api.get<{ users: ManagedRow[] }>("/linking/participants").then((r) => setManaged(r.users ?? [])).catch(() => {});
    api.get<{ connections: ConnectionRow[] }>("/coordinator-connections")
      .then((r) => setConnections((r.connections ?? []).filter((c) => c.status === "ACCEPTED" || c.status === "PENDING")))
      .catch(() => {});
  }, []);
  return useMemo(() => {
    const map = new Map<string, WorkspaceParticipant>();
    const meta = (suburb: string | null | undefined, label: string) => [suburb, label].filter(Boolean).join(" · ");
    managed.forEach((p) => map.set(p.id, { id: p.id, name: p.name, meta: meta(p.suburb, "Managed"), suburb: p.suburb, state: p.state }));
    connections.forEach((c) => {
      if (map.has(c.participant.id)) return;
      map.set(c.participant.id, { id: c.participant.id, name: c.participant.name, meta: meta(c.participant.defaultSuburb, c.status === "ACCEPTED" ? "Connected" : "Pending"), suburb: c.participant.defaultSuburb, state: c.participant.defaultState });
    });
    return [...map.values()];
  }, [managed, connections]);
}

// The selected participant view is shared by every coordinator page, so it survives navigation.
// It is also kept in this tab's session storage, so a reload or a direct link keeps the same participant.
const SCOPE_KEY = "shiftify_coordinator_scope";
const storedScope = () => (typeof window === "undefined" ? null : window.sessionStorage.getItem(SCOPE_KEY));
let scope = storedScope() || "ALL";
const scopeListeners = new Set<() => void>();
function setScope(v: string) {
  scope = v;
  if (typeof window !== "undefined") window.sessionStorage.setItem(SCOPE_KEY, v);
  scopeListeners.forEach((l) => l());
}
function subscribeScope(l: () => void) { scopeListeners.add(l); return () => { scopeListeners.delete(l); }; }

/** "ALL" or a participant id; same value on every coordinator page. */
export function useParticipantScope(): [string, (v: string) => void] {
  return [useSyncExternalStore(subscribeScope, () => scope, () => "ALL"), setScope];
}

/** "Participant view" switcher; opens a menu of participants like the reference workspace. */
export function ParticipantViewSelect({ value, onChange, participants }: { value: string; onChange: (v: string) => void; participants: WorkspaceParticipant[] }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false; };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  const current = participants.find((p) => p.id === value);
  const pick = (id: string) => { onChange(id); if (ref.current) ref.current.open = false; };
  const portfolio = `${participants.length} participant${participants.length === 1 ? "" : "s"} · Whole portfolio`;
  return (
    <details ref={ref} className="sc-switcher">
      <summary aria-label={`Participant view: ${current?.name ?? "All participants"}`}>
        <span className="sc-switcher-symbol"><Users /></span>
        <span className="sc-switcher-copy"><small>Participant view</small><strong>{current ? shortName(current.name) : "All participants"}</strong></span>
        <ChevronDown className="sc-switcher-chevron" />
      </summary>
      <div className="sc-switcher-menu">
        <div className="sc-switcher-heading">Switch participant view</div>
        <button type="button" className={`sc-choice ${value === "ALL" ? "selected" : ""}`} aria-pressed={value === "ALL"} onClick={() => pick("ALL")}>
          <span className="sc-choice-avatar portfolio"><Users /></span>
          <span><strong>All participants</strong><small>{portfolio}</small></span>
          <span className="sc-choice-check" aria-hidden="true">{value === "ALL" ? "✓" : ""}</span>
        </button>
        {participants.length > 0 && <div className="sc-choice-divider" />}
        {participants.map((p) => (
          <button key={p.id} type="button" className={`sc-choice ${value === p.id ? "selected" : ""}`} aria-pressed={value === p.id} onClick={() => pick(p.id)}>
            <span className="sc-choice-avatar">{p.name.trim()[0]?.toUpperCase() ?? "?"}</span>
            <span><strong>{shortName(p.name)}</strong>{p.meta && <small>{p.meta}</small>}</span>
            <span className="sc-choice-check" aria-hidden="true">{value === p.id ? "✓" : ""}</span>
          </button>
        ))}
        <Link href="/participants" className="sc-manage-link" onClick={() => { if (ref.current) ref.current.open = false; }}>
          Manage participants <ArrowRight />
        </Link>
      </div>
    </details>
  );
}

// Pages that don't filter by participant still show the switcher, bound to the shared view.
function SharedParticipantView() {
  const participants = useCoordinatorParticipants();
  const [value, onChange] = useParticipantScope();
  return <ParticipantViewSelect value={value} onChange={onChange} participants={participants} />;
}

// ── Page frame ───────────────────────────────────────────────────────────────

// "Explain this page" popups, keyed by page title (only pages the approved workspace explains).
const EXPLAIN: Record<string, { heading: string; body: string }> = {
  "My Dashboard": { heading: "Your work overview", body: "Open requests are published needs still seeking support. Responses are professional proposals. Confirmed support has passed acceptance and readiness checks. Counts follow the selected participant view." },
  "Participants": { heading: "Participant portfolio", body: "Connect an existing participant by permission request, or record current authority for a managed case. Posting, review, messaging and confirmation are separate permissions." },
  "Requests & Responses": { heading: "Requests and responses", body: "Post for an authorised participant, keep drafts, review responses, pause or close requests, duplicate needs and record external fulfilment. A new published request uses one introductory action; managing its responses does not." },
  "Find Workers & Providers": { heading: "Find support", body: "Browse and save profiles. Growth adds request-specific Direct Invite. Speed adds the Available Now filter. Neither a saved profile nor an invitation reserves capacity." },
  "Confirmed Support": { heading: "Confirmed support", body: "Only agreed arrangements appear here. Manage messages, cancellation and replacement while preserving the original history. Completion review must follow the agreed authority." },
  "Refer & Earn": { heading: "Refer and earn", body: "Subscribed SCs can share a code or link. Ten qualifying registrations unlock one Pro month. This counter is separate from your 10 introductory actions." },
  "Post Support Request": { heading: "Publish a support request", body: "The nine steps collect participant authority, tasks, timing, location, safety, professional requirements, funding, visibility and final review. Drafts are free. The timing label follows the actual start." },
  "Worker Documents": { heading: "Documents workers have submitted", body: "This lists what connected workers have uploaded. Shiftify does not verify documents. When a worker applies to your request, open their documents from the application and check them yourself. Expiry dates are entered by the worker." },
  "Subscription & Billing": { heading: "Subscriptions and purchases", body: "Pro provides core coordination. Growth and Speed are separate optional add-ons. Shift Blast is another separate SMS option; its packages and prices remain undecided." },
  "Add-ons": { heading: "Choose optional tools", body: "Growth, the existing Speed add-on and Shift Blast are independent options for Pro subscribers. Shift Blast does not require purchase of the existing Speed add-on." },
  "Shift Blast SMS": { heading: "Shift Blast SMS", body: "Select an active request and opted-in, eligible recipients. SCs may target workers, Providers or both. Preview the SMS and count before recording a simulated send. Packages and charges are not final." },
  "Your 10 free support-request posts": { heading: "Your introductory allowance", body: "Ten actions are issued once per verified SC, with no expiry and no monthly reset. An action is deducted only after successful new-request publication. Adding or connecting a participant is free. Direct Invite requires Pro and Growth and never uses an introductory post." },
};

/** The "?" button: opens the page's explanation popup (nothing for pages the workspace does not explain). */
export function ExplainButton({ title }: { title: string }) {
  const [open, setOpen] = useState(false);
  const info = EXPLAIN[title];
  if (!info) return null;
  return (
    <>
      <button type="button" aria-label="Explain this page" onClick={() => setOpen(true)} className="grid h-7 w-7 place-items-center rounded-full text-xs font-bold text-[#69707e] hover:bg-slate-100">?</button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 px-4 backdrop-blur-[2px]" onMouseDown={() => setOpen(false)}>
          <div role="dialog" aria-modal="true" aria-label={info.heading} className="w-full max-w-[520px] rounded-xl bg-white shadow-xl" onMouseDown={(e) => e.stopPropagation()}>
            <div className={`flex items-center justify-between border-b ${BORDER} px-6 py-4`}>
              <h2 className="m-0 text-lg font-bold text-[#17181d]">{info.heading}</h2>
              <button type="button" aria-label="Close" onClick={() => setOpen(false)} className={`grid h-8 w-8 place-items-center rounded-lg border ${BORDER} text-slate-600 hover:bg-slate-50`}>×</button>
            </div>
            <div className="space-y-4 p-6">
              <p className="m-0 text-sm leading-relaxed text-slate-600">{info.body}</p>
              <Link href="/help-safety" className="text-sm font-semibold text-[#c91355] underline" onClick={() => setOpen(false)}>Read the feature guide</Link>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/** "How it works" popup for the free-actions allowance (dashboard plan strip). */
export function HowItWorksButton({ className = "" }: { className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`min-h-[28px] rounded-lg px-2.5 py-1 text-[11px] font-semibold text-[#69707e] hover:text-[#17181d] ${className}`}>How it works</button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 px-4 backdrop-blur-[2px]" onMouseDown={() => setOpen(false)}>
          <div role="dialog" aria-modal="true" aria-label="Your free actions" className="w-full max-w-[560px] rounded-xl bg-white shadow-xl" onMouseDown={(e) => e.stopPropagation()}>
            <div className={`flex items-center justify-between border-b ${BORDER} px-6 py-4`}>
              <h2 className="m-0 text-lg font-bold text-[#17181d]">Your free actions</h2>
              <button type="button" aria-label="Close" onClick={() => setOpen(false)} className={`grid h-8 w-8 place-items-center rounded-lg border ${BORDER} text-slate-600 hover:bg-slate-50`}>×</button>
            </div>
            <div className="space-y-3 p-6 text-sm leading-relaxed text-slate-600">
              <p className="m-0 font-bold text-[#17181d]">10 free support-request posts, once only</p>
              <p className="m-0">One free post is used when a new participant support request is successfully published. Adding or connecting a participant, drafts, browsing, reviewing responses, messages and confirming or managing that request do not use a post. There is no expiry or monthly reset.</p>
              <p className="m-0">Direct Invite is a separate paid feature requiring active Pro + Growth. It is not included in the 10 free posts or a Shift Pass, and does not use a free post.</p>
              <p className="m-0">When all ten are used, existing matters remain accessible. A new request needs Pro or one $19.99 Shift Pass. Receiving an invitation never uses a participant’s allowance.</p>
              <Link href="/subscription" onClick={() => setOpen(false)} className="inline-flex min-h-[38px] items-center rounded-lg border border-[#e4e6ed] px-4 text-[13px] font-semibold text-[#17181d] hover:bg-slate-50">View plans</Link>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function WorkspacePage({ title, description, actions, participantView, children, providerCrumb, hideHead }: {
  title: string; description: string; actions?: ReactNode;
  /** Coordinator layout only: the page draws its own title block, so keep just the Participant view selector row. */
  hideHead?: boolean;
  /** Pass to show the Participant view selector next to the actions. */
  participantView?: { value: string; onChange: (v: string) => void; participants: WorkspaceParticipant[] };
  children: ReactNode;
  /** Breadcrumb shown when a Provider opens a shared page (e.g. "Provider / Worker checks"). */
  providerCrumb?: string;
}) {
  const { user } = useAuth();
  // Provider workspace: the Provider page head (breadcrumb, title, actions) and no Support Coordinator participant switcher.
  if (user?.activeRole === "PROVIDER") {
    return (
      <div className="pd-workspace">
        <div className="pd-content">
          <div className="pd-breadcrumb">{providerCrumb ?? `Provider / ${title}`}</div>
          <div className="pd-page-head">
            <div>
              <h1>{title}</h1>
              <p>{description}</p>
            </div>
            {actions ? <div className="pd-buttons">{actions}</div> : null}
          </div>
          <div className="space-y-6">{children}</div>
        </div>
      </div>
    );
  }
  // Shared pages (Settings, Notifications, Documents…) opened by a Participant, independent Support Worker or
  // Plan Manager use that workspace's page head (breadcrumb + area tabs) instead of the coordinator header.
  if (isWorkspaceRole(user?.activeRole, user?.accountType === "MANAGED")) {
    return (
      <>
        <PageHeader title={title} description={description} actions={actions} />
        <div className="ws-page space-y-6">{children}</div>
      </>
    );
  }
  return (
    <div className="container-page space-y-6 py-8">
      <div className={`flex flex-wrap items-start gap-4 ${hideHead ? "justify-end" : "justify-between"}`}>
        {!hideHead && (
          <div>
            <h1 className="text-[28px] font-semibold leading-tight text-[#17181d]">{title}</h1>
            <p className="mt-1 text-[13px] text-[#69707e]">{description}</p>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3">
          {participantView ? <ParticipantViewSelect {...participantView} /> : <SharedParticipantView />}
          {actions}
          <ExplainButton title={title} />
        </div>
      </div>
      {children}
    </div>
  );
}

// Buttons inside a panel use the demo's compact "row" size unless they pass `size`.
const ButtonSizeContext = createContext<"md" | "row">("md");

export function Panel({ title, action, children, bodyClassName = "p-5" }: { title?: string; action?: ReactNode; children: ReactNode; bodyClassName?: string }) {
  return (
    <ButtonSizeContext.Provider value="row">
      <section className={`rounded-xl border ${BORDER} bg-white`}>
        {title && (
          <header className={`flex items-center justify-between gap-3 border-b ${BORDER} px-5 py-[17px]`}>
            <h2 className="text-base font-semibold leading-[1.35] tracking-normal text-[#17181d]">{title}</h2>
            {action}
          </header>
        )}
        <div className={bodyClassName}>{children}</div>
      </section>
    </ButtonSizeContext.Provider>
  );
}

/** White strip that holds search inputs and filters above a list. */
export function FilterBar({ children }: { children: ReactNode }) {
  return <div className={`flex flex-wrap items-center gap-3 rounded-xl border ${BORDER} bg-white p-4`}>{children}</div>;
}

export const fieldClass = `h-10 max-w-full rounded-lg border ${BORDER} bg-white px-3 text-[13px] text-[#17181d] outline-none focus:border-brand-600`;

// ── Buttons and links ────────────────────────────────────────────────────────

export function HeaderLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} className="inline-flex min-h-[36px] items-center rounded-lg px-3 py-[7px] text-sm font-semibold text-[#69707e] hover:text-[#17181d]">{children}</Link>;
}

const outlineBase = `inline-flex items-center justify-center gap-[7px] rounded-lg border ${BORDER} bg-white font-semibold text-[#17181d] hover:border-[#bfc3ce] hover:bg-[#f5f6f9] disabled:opacity-50`;
const primaryBase = "inline-flex items-center justify-center gap-[7px] rounded-lg border border-[#c91355] bg-[#c91355] font-semibold text-white hover:bg-[#a10e43] disabled:opacity-50";
const SIZE = {
  md: "min-h-[38px] px-[14px] py-[9px] text-[13px]",
  row: "min-h-[36px] px-3 py-[7px] text-sm",
  xs: "min-h-[28px] px-[10px] py-1 text-[11px]",
} as const;
type ButtonSize = keyof typeof SIZE;

export function OutlineButton({ href, onClick, children, className = "", disabled, size }: { href?: string; onClick?: () => void; children: ReactNode; className?: string; disabled?: boolean; size?: ButtonSize }) {
  const ctx = useContext(ButtonSizeContext);
  const cls = `${outlineBase} ${SIZE[size ?? ctx]} ${className}`;
  if (href) return <Link href={href} className={cls}>{children}</Link>;
  return <button type="button" onClick={onClick} disabled={disabled} className={cls}>{children}</button>;
}

export function PrimaryButton({ href, onClick, children, className = "", disabled, type = "button", size }: { href?: string; onClick?: () => void; children: ReactNode; className?: string; disabled?: boolean; type?: "button" | "submit"; size?: ButtonSize }) {
  const ctx = useContext(ButtonSizeContext);
  const cls = `${primaryBase} ${SIZE[size ?? ctx]} ${className}`;
  if (href) return <Link href={href} className={cls}>{children}</Link>;
  return <button type={type} onClick={onClick} disabled={disabled} className={cls}>{children}</button>;
}

/** Pill-style section tabs ("All requests · Responses · Post support request"). */
export function SubTabs({ items }: { items: { label: string; href?: string; onClick?: () => void; active?: boolean }[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((t) => {
        const cls = `rounded-lg border px-3 py-2 text-[13px] font-semibold ${t.active ? "border-[#e5a5be] bg-[#fff0f5] text-[#c91355]" : `${BORDER} bg-white text-[#17181d] hover:bg-slate-50`}`;
        return t.href
          ? <Link key={t.label} href={t.href} className={cls}>{t.label}</Link>
          : <button key={t.label} type="button" onClick={t.onClick} className={cls}>{t.label}</button>;
      })}
    </div>
  );
}

// ── Chips and empty states ───────────────────────────────────────────────────

export type ChipTone = "green" | "red" | "blue" | "amber" | "slate" | { bg: string; color: string };

export function Chip({ tone, children }: { tone: ChipTone; children: ReactNode }) {
  const cls = typeof tone === "string"
    ? { green: "bg-[#e8f8f1] text-[#087c5b]", red: "bg-[#fff0f3] text-[#c51e44]", blue: "bg-[#edf2ff] text-[#476ac0]", amber: "bg-[#fff5e7] text-[#b96608]", slate: "bg-[#edf0f5] text-[#66717f]" }[tone]
    : "";
  const style = typeof tone === "string" ? undefined : { background: tone.bg, color: tone.color };
  return <span className={`rounded-md px-2 py-1 text-[10px] font-bold leading-[13px] ${cls}`} style={style}>{children}</span>;
}

/** Number card: small muted label above a large figure. */
export function StatCard({ label, value, href }: { label: string; value: ReactNode; href?: string }) {
  const body = (
    <>
      <p className="text-xs text-[#69707e]">{label}</p>
      <p className="mt-2 font-display text-[30px] font-semibold leading-none text-[#17181d]">{value}</p>
    </>
  );
  const cls = `block rounded-xl border ${BORDER} bg-white p-6`;
  return href ? <Link href={href} className={`${cls} hover:border-[#dca3ba]`}>{body}</Link> : <div className={cls}>{body}</div>;
}

/** Bordered table with small uppercase-free muted headings, as used in Reports and Team access. */
export function DataTable({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className={`overflow-x-auto rounded-lg border ${BORDER}`}>
      <table className="w-full border-collapse text-left text-xs text-[#17181d]">
        <thead className="bg-[#f8f9fb]">
          <tr>{head.map((h) => <th key={h} className="p-[14px] text-[11px] font-bold text-[#69707e]">{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className={`border-t ${BORDER}`}>{r.map((c, j) => <td key={j} className="p-[14px] align-middle">{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Muted note box inside a panel. */
export function Note({ children }: { children: ReactNode }) {
  return <div className="rounded-lg bg-[#f5f6f9] px-4 py-3 text-xs leading-relaxed text-[#69707e]">{children}</div>;
}

/** Label / value line ("Organisation   Harbour Support Coordination"). */
export function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={`grid grid-cols-[160px_minmax(0,1fr)] gap-4 border-b ${BORDER} py-3 text-[13px] last:border-b-0`}>
      <span className="text-[#69707e]">{label}</span>
      <span className="font-semibold text-[#17181d]">{children}</span>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-10 text-center text-sm text-slate-500">{children}</p>;
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{children}</div>;
}

export function Avatar({ name, tone = "pink" }: { name: string; tone?: "pink" | "blue" }) {
  const letters = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  return (
    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold ${tone === "pink" ? "bg-[#fde8f0] text-[#c91355]" : "bg-[#e9f1ff] text-[#315aa0]"}`}>
      {letters || "?"}
    </span>
  );
}

// ── Request timing ───────────────────────────────────────────────────────────

export const TIERS: { key: string; label: string; range: string }[] = [
  { key: "LAST_MINUTE",       label: "Last Minute",     range: "Now–2 hours" },
  { key: "URGENT",      label: "Urgent",       range: "Over 2–6 hours" },
  { key: "SHORT_NOTICE", label: "Short Notice", range: "Over 6–48 hours" },
  { key: "ROUTINE",     label: "Routine",      range: "Over 48 hours" },
];
export const TIER_LABEL: Record<string, string> = Object.fromEntries(TIERS.map((t) => [t.key, t.label]));

// Coordinator-workspace palette (display only; stored urgency values are unchanged).
const TIER_STYLE: Record<string, { bg: string; color: string; solid: string }> = {
  ALL:         { bg: "#ffeaed", color: "#b71d3e", solid: "#d62056" },
  LAST_MINUTE:       { bg: "#ffeaed", color: "#b71d3e", solid: "#d62056" },
  URGENT:      { bg: "#fff5e7", color: "#b96608", solid: "#d58b22" },
  SHORT_NOTICE: { bg: "#e9f1ff", color: "#315aa0", solid: "#3a9d94" },
  ROUTINE:     { bg: "#edf2ff", color: "#476ac0", solid: "#587cc1" },
};
export const tierStyle = (urgency?: string) => TIER_STYLE[urgency || "ROUTINE"] ?? TIER_STYLE.ROUTINE;

/** The five timing cards with a coloured top edge and a count. */
export function TierTabs({ value, onChange, count, loading }: { value: string; onChange: (k: string) => void; count: (k: string) => number; loading?: boolean }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
      {[{ key: "ALL", label: "All", range: "All timings" }, ...TIERS].map((t) => {
        const active = value === t.key;
        const solid = tierStyle(t.key).solid;
        return (
          <button
            key={t.key}
            type="button"
            onClick={() => onChange(t.key)}
            className={`flex items-center justify-between rounded-[9px] border px-3 py-2.5 text-left text-xs font-medium ${active ? "border-[#f0b8cc] bg-[#fff0f6]" : "border-[#dfe3eb] bg-white hover:bg-slate-50"}`}
            style={{ borderTopColor: solid, borderTopWidth: 3 }}
          >
            <span>
              <span className={`block text-xs font-medium ${active ? "text-[#ae1a50]" : "text-[#252a34]"}`}>{t.label}</span>
              <span className="mt-1.5 block text-[10px] font-normal text-[#8993a1]">{t.range}</span>
            </span>
            <span className={`text-xs font-bold ${active ? "text-[#ae1a50]" : "text-[#252a34]"}`}>{loading ? "…" : count(t.key)}</span>
          </button>
        );
      })}
    </div>
  );
}

/** A request row with a coloured left edge, chips, title, meta lines and actions on the right. */
export function RequestRow({ urgency, chips, title, meta, detail, actions }: { urgency?: string; chips: ReactNode; title: string; meta?: string; detail?: string; actions: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-4">
      <div className="min-w-0">
        <div className="flex flex-wrap gap-1.5">{chips}</div>
        <p className="mt-2 truncate text-sm font-semibold text-[#17181d]">{title}</p>
        {meta && <p className="mt-[5px] text-xs text-[#69707e]">{meta}</p>}
        {detail && <p className="mt-[5px] text-xs text-[#69707e]">{detail}</p>}
      </div>
      <div className="flex shrink-0 flex-wrap justify-end gap-2">{actions}</div>
    </div>
  );
}

// ── Formatting ───────────────────────────────────────────────────────────────

export function shortName(name: string): string {
  const [first, last] = name.trim().split(/\s+/);
  return last ? `${first} ${last[0]}.` : first;
}

export function when(iso?: string | null): string {
  if (isScheduleTbc(iso)) return SCHEDULE_TBC_LABEL;
  if (!iso) return "";
  return new Date(iso).toLocaleString("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}
