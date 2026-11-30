"use client";

// Plan Manager "Active Referrals" (client guide, 5 Nov 2026): search and status filters; Manage offers Edit,
// Pause/Resume, Duplicate, Invite professional and Close. Closing a referral never cancels existing service agreements.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, ClipboardList } from "lucide-react";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { TimingCards, TierBadge } from "@/components/provider/timing";
import { DISPLAY_CLS, Notice, type PmReferral } from "@/components/pm/pm-shared";

const STATUSES = ["Live", "Proposed to participant", "Offer sent", "Connected", "Gap reopened", "Paused", "Draft", "Closed"];

export default function PmReferralsPage() {
  const router = useRouter();
  const [rows, setRows] = useState<PmReferral[] | null>(null);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [tier, setTier] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmClose, setConfirmClose] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = () => api.get<{ referrals: PmReferral[] }>("/pm/workspace/referrals").then((r) => setRows(r.referrals ?? [])).catch((e) => { setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not load referrals" }); setRows([]); });
  useEffect(() => { void load(); }, []);

  async function act(id: string, kind: "pause" | "resume" | "duplicate" | "cancel") {
    setBusy(`${kind}:${id}`); setMsg(null);
    try {
      if (kind === "duplicate") { const r = await api.post<{ job: { id: string } }>(`/jobs/${id}/duplicate`, {}); router.push(`/jobs/${r.job.id}`); return; }
      await api.patch(`/jobs/${id}/${kind}`, kind === "cancel" ? { reasonCategory: "OTHER", reason: "Referral closed by the Plan Manager" } : {});
      setMsg({ ok: true, text: { pause: "Referral paused. Existing responses stay available.", resume: "Referral resumed.", cancel: "Referral closed. Existing service agreements are not cancelled." }[kind] });
      setConfirmClose(null);
      await load();
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "That action failed" }); }
    finally { setBusy(null); }
  }

  const needle = q.trim().toLowerCase();
  const base = useMemo(() => (rows ?? []).filter((r) => (!status || r.display === status) && (!needle || r.title.toLowerCase().includes(needle) || (r.participantShort ?? "").toLowerCase().includes(needle) || r.suburb.toLowerCase().includes(needle))), [rows, status, needle]);
  const shown = base.filter((r) => !tier || r.urgency === tier);
  return (
    <>
      <PageHeader title="Active Referrals" description="Authorised open referrals and their provider options. Timing follows the start time, not any paid feature."
        actions={<Link href="/referrals/post" className="pd-btn pd-btn-primary"><Plus />Post Referral Request</Link>} />
      <div className="ws-page">
        <Notice msg={msg} />
        <TimingCards value={tier} onChange={setTier} count={(k) => base.filter((r) => !k || r.urgency === k).length} />
        <section className="pd-panel">
          <div className="pd-toolbar">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search referral, participant or suburb" aria-label="Search referrals" />
            <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status"><option value="">All statuses</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
          </div>
          <div className="pd-panel-head"><h2>Referrals</h2></div>
          {rows === null ? <div className="pd-quiet-empty">Loading…</div> : shown.length === 0 ? (
            <div className="pd-empty"><ClipboardList /><h3>No referrals in this view</h3><p>Post a referral under current participant authority and an active Basic plan.</p></div>
          ) : (
            <div style={{ padding: "8px 0" }}>
              {shown.map((r) => (
                <article key={r.id} className="pd-request-row">
                  <div>
                    <div className="pd-row-title"><TierBadge urgency={r.urgency} /><strong>{r.title}</strong><span className={DISPLAY_CLS[r.display] ?? "pd-badge"}>{r.display}</span>{r.isRecurring && <span className="pd-badge">Recurring</span>}</div>
                    <div className="pd-row-meta">
                      {r.participantShort && <span>{r.participantShort}</span>}<span>{r.suburb}</span>
                      <span>{new Date(r.scheduledStartAt).toLocaleString("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
                      <span>{r.responses} response{r.responses === 1 ? "" : "s"}{r.newResponses ? ` · ${r.newResponses} new` : ""}</span>
                    </div>
                  </div>
                  <div className="pd-row-end"><div className="pd-buttons">
                    <Link href={`/jobs/${r.id}`} className="pd-btn pd-btn-sm">Manage</Link>
                    {r.responses > 0 && <Link href={`/pm/responses?referral=${r.id}`} className="pd-btn pd-btn-sm">Responses</Link>}
                    {r.status === "OPEN" && (r.paused
                      ? <button type="button" className="pd-btn pd-btn-sm" disabled={busy !== null} onClick={() => act(r.id, "resume")}>Resume</button>
                      : <button type="button" className="pd-btn pd-btn-sm" disabled={busy !== null} onClick={() => act(r.id, "pause")}>Pause</button>)}
                    <button type="button" className="pd-btn pd-btn-sm" disabled={busy !== null} onClick={() => act(r.id, "duplicate")}>Duplicate</button>
                    {r.status === "OPEN" && <Link href={`/workers/available?forJobId=${r.id}`} className="pd-btn pd-btn-sm">Send direct offer</Link>}
                    {["OPEN", "DRAFT"].includes(r.status) && (confirmClose === r.id
                      ? <><button type="button" className="pd-btn pd-btn-sm" style={{ color: "#da2950", borderColor: "#da2950" }} disabled={busy !== null} onClick={() => act(r.id, "cancel")}>Yes, close</button><button type="button" className="pd-btn pd-btn-sm" onClick={() => setConfirmClose(null)}>Keep</button></>
                      : <button type="button" className="pd-btn pd-btn-sm" onClick={() => setConfirmClose(r.id)}>Close</button>)}
                  </div></div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
