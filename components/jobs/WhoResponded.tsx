"use client";

// Option A "Who responded" card, shared by the Coordinator, Participant and Provider job pages.
// The page keeps its own data and actions: it hands this card a normalised list plus slots for the
// extra detail (renderBody) and the buttons (renderActions). The card owns the layout, sorting and compare.
import { useEffect, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { Portal } from "@/components/ui/portal";
import { UnavailableBadge, type Unavailable } from "@/components/jobs/Unavailable";

export interface Responder {
  id: string;
  name: string;
  avatarUrl?: string | null;
  isProvider: boolean;
  /** Small grey chip beside the name, e.g. "Support Worker" or "Organisation response". */
  roleLabel: string;
  businessName?: string | null;
  ndisLabel?: string | null;
  /** One summary line: rating, rate, coverage, responded. */
  meta: string;
  rateNum: number | null;
  ratingNum: number | null;
  respondedAt: string;
  unavailable?: Unavailable;
  /** Shown instead of the "Best match" tag, e.g. "Offer sent" or "Confirmed". */
  statusLabel?: string | null;
  compare: { rate: string; rating: string; coverage: string; status: string };
}

type SortKey = "best" | "rate" | "rating" | "newest";
const SORT_LABEL: Record<SortKey, string> = { best: "Best match", rate: "Lowest rate", rating: "Highest rating", newest: "Newest" };

export function sortResponders(items: Responder[], key: SortKey): Responder[] {
  const list = [...items];
  if (key === "rate") return list.sort((a, b) => (a.rateNum ?? Infinity) - (b.rateNum ?? Infinity));
  if (key === "rating") return list.sort((a, b) => (b.ratingNum ?? -1) - (a.ratingNum ?? -1));
  if (key === "newest") return list.sort((a, b) => new Date(b.respondedAt).getTime() - new Date(a.respondedAt).getTime());
  // Best match keeps the order the API returns; people who are no longer free go last.
  return list.sort((a, b) => Number(!!a.unavailable) - Number(!!b.unavailable));
}

function Avatar({ r, tone }: { r: Responder; tone: "rose" | "dark" | "light" }) {
  if (r.avatarUrl) return <img src={r.avatarUrl} alt={r.name} className="h-12 w-12 shrink-0 rounded-xl object-cover" />;
  const letters = r.name.split(" ").map((p) => p[0] ?? "").join("").slice(0, 2).toUpperCase();
  const cls = tone === "rose" ? "bg-[#c91355] text-white" : tone === "dark" ? "bg-[#17181d] text-white" : "bg-[#f7dbe3] text-[#c91355]";
  return <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-base font-bold ${cls}`}>{letters}</span>;
}

function CompareDialog({ items, onClose }: { items: Responder[]; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <Portal>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
        <div role="dialog" aria-modal="true" aria-label="Compare responses" className="w-full max-w-3xl rounded-2xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
          <div className="mb-4 flex items-start justify-between gap-4"><h2 className="m-0 text-lg font-bold">Compare responses</h2>
            <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1 text-slate-400 hover:bg-slate-100"><X className="h-5 w-5" /></button></div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead><tr className="border-b border-[#e4e6ed] text-xs uppercase text-slate-500">
                <th className="py-2 pr-3">Name</th><th className="py-2 pr-3">Role</th><th className="py-2 pr-3">Rate</th><th className="py-2 pr-3">Rating</th><th className="py-2 pr-3">Coverage</th><th className="py-2 pr-3">Status</th>
              </tr></thead>
              <tbody>
                {items.map((r) => (
                  <tr key={r.id} className="border-b border-[#f0f1f5] align-top">
                    <td className="py-2 pr-3 font-semibold">{r.name}</td>
                    <td className="py-2 pr-3">{r.roleLabel}</td>
                    <td className="py-2 pr-3">{r.compare.rate}</td>
                    <td className="py-2 pr-3">{r.compare.rating}</td>
                    <td className="py-2 pr-3">{r.compare.coverage}</td>
                    <td className="py-2 pr-3">{r.compare.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </Portal>
  );
}

export function WhoResponded({
  items, title = "Who responded", count, subtitle, footer, emptyText = "No responses yet.",
  sort, toolbar, onCompare, compareLabel = "Compare", listOverride, after, renderBody, renderActions, actionsBelow = false, id,
}: {
  items: Responder[];
  title?: string;
  /** Defaults to items.length; the Provider page passes its server total. */
  count?: number;
  subtitle: ReactNode;
  footer?: ReactNode;
  emptyText?: string;
  /** Server-side sort (Provider page). Leave out to sort here in the browser. */
  sort?: { value: string; options: [string, string][]; onChange: (v: string) => void };
  /** Extra controls under the heading, e.g. the Provider filter chips. */
  toolbar?: ReactNode;
  /** The page's own compare view (Provider page). Leave out for the built-in compare popup. */
  onCompare?: () => void;
  compareLabel?: string;
  /** Replaces the list, e.g. the Provider side-by-side compare table. */
  listOverride?: ReactNode;
  /** Rendered under the list, inside the card (e.g. a Show more button). */
  after?: ReactNode;
  renderBody?: (r: Responder) => ReactNode;
  renderActions?: (r: Responder, index: number) => ReactNode;
  /** Put the buttons on their own row under the card body (use when the body is tall or has many buttons). */
  actionsBelow?: boolean;
  id?: string;
}) {
  const [localSort, setLocalSort] = useState<SortKey>("best");
  const [comparing, setComparing] = useState(false);
  const ordered = sort ? items : sortResponders(items, localSort);
  return (
    <section id={id} className="rounded-2xl border border-[#e4e6ed] bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="m-0 text-xl font-bold">{title} <span className="text-slate-400">({count ?? items.length})</span></h2>
          <p className="m-0 mt-1 text-sm text-slate-500">{subtitle}</p>
        </div>
        {items.length >= 2 && (
          <button type="button" onClick={() => (onCompare ? onCompare() : setComparing(true))} className="rounded-lg border border-[#d8dce6] px-4 py-2 text-sm">{compareLabel}</button>
        )}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm">Sort by
          {sort ? (
            <select aria-label="Sort responses" value={sort.value} onChange={(e) => sort.onChange(e.target.value)} className="rounded-lg border border-[#d8dce6] px-3 py-2">
              {sort.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          ) : (
            <select aria-label="Sort responses" value={localSort} onChange={(e) => setLocalSort(e.target.value as SortKey)} className="rounded-lg border border-[#d8dce6] px-3 py-2">
              {(["best", "rate", "rating"] as SortKey[]).map((k) => <option key={k} value={k}>{SORT_LABEL[k]}</option>)}
            </select>
          )}
        </label>
        {toolbar}
      </div>
      {listOverride ?? (
        <ul className="mt-4 space-y-4 p-0">
          {ordered.map((r, i) => (
            <li key={r.id} className={`flex flex-wrap items-start gap-x-4 gap-y-3 rounded-xl border p-4 ${i === 0 && !r.unavailable ? "border-2 border-[#c91355]" : "border-[#e4e6ed]"} ${r.unavailable ? "bg-slate-50 opacity-60" : ""}`}>
              <Avatar r={r} tone={i === 0 ? "rose" : r.isProvider ? "dark" : "light"} />
              <div className="min-w-0 flex-1 basis-48">
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="text-base">{r.name}</strong>
                  <UnavailableBadge reason={r.unavailable} />
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs">{r.roleLabel}</span>
                  {r.ndisLabel && <span className="rounded-full bg-[#e3f5f0] px-2 py-0.5 text-xs font-semibold text-[#17805f]">{r.ndisLabel}</span>}
                  {r.statusLabel
                    ? <span className="rounded-full bg-[#eef0f4] px-2 py-0.5 text-xs font-semibold text-slate-600">{r.statusLabel}</span>
                    : i === 0 && !r.unavailable && <span className="rounded-full bg-[#fbe6ee] px-2 py-0.5 text-xs font-semibold text-[#c91355]">Best match</span>}
                </div>
                {r.businessName && <p className="m-0 mt-1 text-sm text-slate-500">{r.businessName}</p>}
                <p className="m-0 mt-1 text-sm text-slate-500">{r.meta}</p>
                {renderBody?.(r)}
              </div>
              <div className={actionsBelow ? "flex w-full flex-wrap items-center gap-2 border-t border-[#eef0f4] pt-3 [&>span:first-child]:mr-auto" : "flex flex-wrap items-center gap-2"}>{renderActions?.(r, i)}</div>
            </li>
          ))}
        </ul>
      )}
      {after}
      {items.length === 0 && <p className="mt-4 text-sm text-slate-500">{emptyText}</p>}
      {footer && <div className="m-0 mt-4 rounded-lg bg-[#f4f5f8] p-3 text-sm text-slate-600">{footer}</div>}
      {comparing && <CompareDialog items={ordered} onClose={() => setComparing(false)} />}
    </section>
  );
}
