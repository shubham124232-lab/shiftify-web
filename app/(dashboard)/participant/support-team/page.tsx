"use client";

// Participant "My Support Team" (client demo): who helps with the participant's support, and which tasks a Support
// Coordinator or representative may help with. A connection alone does not give permission for everything; each
// permission is granted separately and enforced by the server.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Users, UserCheck } from "lucide-react";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { useParticipantJobs, stageOf } from "@/components/participant/ParticipantRequestList";
import { permLabel } from "@/components/pm/pm-shared";
import { SupportPersonRecords } from "@/components/participant/SupportPersonRecords";

interface PmCaseReq { id: string; planManager: { id: string; name: string }; permissionStatus: string; requestedPermissions: string[]; approvedPermissions: string[]; sourcingAuthority: boolean }

interface CoordConnection {
  id: string; status: "PENDING" | "ACCEPTED" | "DECLINED"; initiatedBy: "COORDINATOR" | "PARTICIPANT";
  coordinator: { id: string; name: string };
  canViewInfo: boolean; canPostRequests: boolean; canConfirmBookings: boolean;
  [k: string]: unknown;
}

const PERMS: { key: string; label: string }[] = [
  { key: "canViewInfo", label: "View my support information" },
  { key: "canPostRequests", label: "Post requests on my behalf" },
  { key: "canConfirmBookings", label: "Confirm bookings" },
];

export default function ParticipantSupportTeamPage() {
  const { jobs } = useParticipantJobs();
  const [conns, setConns] = useState<CoordConnection[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [addingPerson, setAddingPerson] = useState(false);

  const [pmCases, setPmCases] = useState<PmCaseReq[] | null>(null);
  const [chosen, setChosen] = useState<Record<string, string[]>>({});
  const loadPm = () => api.get<{ cases: PmCaseReq[] }>("/pm/my-cases").then((r) => setPmCases(r.cases ?? [])).catch(() => setPmCases([]));
  useEffect(() => { void loadPm(); }, []);
  async function answerPm(c: PmCaseReq, action: "APPROVE" | "DECLINE" | "REVOKE") {
    setBusy(`pm:${c.id}`); setError(null);
    try { await api.patch(`/pm/my-cases/${c.id}`, { action, permissions: chosen[c.id] ?? c.requestedPermissions }); await loadPm(); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not update your Plan Manager's access"); }
    finally { setBusy(null); }
  }

  const load = () => api.get<{ connections: CoordConnection[] }>("/coordinator-connections")
    .then((r) => setConns(r.connections ?? []))
    .catch((e) => { setError(e instanceof Error ? e.message : "Could not load your support people"); setConns([]); });
  useEffect(() => { void load(); }, []);

  // Selected Providers and agreed workers: anyone delivering a confirmed, current or completed arrangement.
  const team = useMemo(() => {
    const m = new Map<string, { name: string; count: number; latest: string; stage: string }>();
    for (const j of jobs ?? []) {
      const stage = stageOf(j);
      if (!j.deliveredByName || ["Open", "Responses received", "Cancelled"].includes(stage)) continue;
      const cur = m.get(j.deliveredByName);
      if (!cur || cur.latest < j.scheduledStartAt) m.set(j.deliveredByName, { name: j.deliveredByName, count: (cur?.count ?? 0) + 1, latest: j.scheduledStartAt, stage });
      else cur.count += 1;
    }
    return [...m.values()].sort((a, b) => b.latest.localeCompare(a.latest));
  }, [jobs]);

  async function toggle(c: CoordConnection, key: string) {
    setBusy(`${c.id}:${key}`); setError(null);
    try { await api.patch(`/coordinator-connections/${c.id}/permissions`, { [key]: !c[key] }); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not update that permission"); }
    finally { setBusy(null); }
  }

  const active = (conns ?? []).filter((c) => c.status !== "DECLINED");
  return (
    <>
      <PageHeader title="My Support Team" description="Choose who helps with your support and review their access." />
      <div className="ws-page">
        {error && <p className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
        <section className="pd-panel">
          <div className="pd-panel-head"><h2>Your selected support</h2></div>
          {jobs === null ? <div className="pd-quiet-empty">Loading…</div> : team.length === 0 ? (
            <div className="pd-empty"><Users /><h3>No selected professionals yet</h3><p>Selected Providers and agreed workers appear after the relevant steps.</p></div>
          ) : (
            <div style={{ padding: "8px 0" }}>
              {team.map((t) => (
                <article key={t.name} className="pd-request-row">
                  <div><div className="pd-row-title"><strong>{t.name}</strong><span className="pd-badge">{t.stage}</span></div>
                    <div className="pd-row-meta"><span>{t.count} arrangement{t.count === 1 ? "" : "s"}</span><span>Latest {new Date(t.latest).toLocaleDateString("en-AU", { day: "numeric", month: "short" })}</span></div></div>
                  <div className="pd-row-end"><Link href="/participant/support" className="pd-btn pd-btn-md">View support</Link></div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="pd-panel">
          <div className="pd-panel-head"><h2>Plan Manager access</h2></div>
          <p className="m-0 px-6 pt-4 text-sm text-[#69707e]">Your Plan Manager can only help with what you approve. You can approve fewer permissions than they asked for, and revoke access at any time.</p>
          {pmCases === null ? <div className="pd-quiet-empty">Loading…</div> : pmCases.filter((c) => c.permissionStatus !== "DECLINED").length === 0 ? (
            <div className="pd-quiet-empty">No Plan Manager has asked for access.</div>
          ) : (
            <div className="space-y-3 p-6">
              {pmCases.filter((c) => c.permissionStatus !== "DECLINED").map((c) => (
                <div key={c.id} className="rounded-xl border border-[#e4e6ed] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-[15px] text-[#17181d]">{c.planManager.name}</strong>
                    <span className={`pd-badge ${c.permissionStatus === "APPROVED" ? "pd-badge-green" : c.permissionStatus === "PENDING" ? "pd-badge-urgent" : ""}`}>{c.permissionStatus === "APPROVED" ? "Approved" : c.permissionStatus === "PENDING" ? "Waiting for you" : "Revoked"}</span>
                  </div>
                  {c.permissionStatus === "PENDING" ? (
                    <>
                      <div className="mt-3 grid gap-1 sm:grid-cols-2">
                        {c.requestedPermissions.map((p) => {
                          const sel = chosen[c.id] ?? c.requestedPermissions;
                          return <label key={p} className="flex items-center gap-2 text-sm text-[#17181d]"><input type="checkbox" checked={sel.includes(p)} onChange={(e) => setChosen({ ...chosen, [c.id]: e.target.checked ? [...sel, p] : sel.filter((x) => x !== p) })} />{permLabel(p)}</label>;
                        })}
                      </div>
                      <div className="pd-buttons mt-3">
                        <button type="button" className="pd-btn pd-btn-sm pd-btn-primary" disabled={busy !== null || (chosen[c.id] ?? c.requestedPermissions).length === 0} onClick={() => answerPm(c, "APPROVE")}>Approve selected</button>
                        <button type="button" className="pd-btn pd-btn-sm" disabled={busy !== null} onClick={() => answerPm(c, "DECLINE")}>Decline</button>
                      </div>
                    </>
                  ) : c.permissionStatus === "APPROVED" ? (
                    <>
                      <p className="m-0 mt-2 text-sm text-[#69707e]">{c.approvedPermissions.map(permLabel).join(" · ")}</p>
                      <button type="button" className="pd-btn pd-btn-sm mt-3" disabled={busy !== null} onClick={() => answerPm(c, "REVOKE")}>Revoke access</button>
                    </>
                  ) : <p className="m-0 mt-2 text-sm text-[#69707e]">Access revoked. Your Plan Manager can ask again if you need their help.</p>}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="pd-panel">
          <div className="pd-panel-head">
            <h2>Support Coordinator &amp; representatives</h2>
            <button type="button" className="pd-btn pd-btn-sm" onClick={() => setAddingPerson(true)}>Add a support person</button>
          </div>
          <p className="m-0 px-6 pt-4 text-sm text-[#69707e]">Choose which tasks a person may help with. A connection alone does not give permission for everything.</p>
          {conns === null ? <div className="pd-quiet-empty">Loading…</div> : active.length === 0 ? (
            <div className="pd-empty"><UserCheck /><h3>No coordinator or representative recorded</h3><p>Connect with a Support Coordinator, then choose what they may help with.</p></div>
          ) : (
            <div className="space-y-3 p-6">
              {active.map((c) => (
                <div key={c.id} className="rounded-xl border border-[#e4e6ed] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-[15px] text-[#17181d]">{c.coordinator.name}</strong>
                    <span className={`pd-badge ${c.status === "ACCEPTED" ? "pd-badge-green" : ""}`}>{c.status === "ACCEPTED" ? "Connected" : "Pending"}</span>
                  </div>
                  {c.status === "ACCEPTED" ? (
                    <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
                      {PERMS.map((p) => (
                        <label key={p.key} className="flex items-center gap-2 text-sm text-[#17181d]">
                          <input type="checkbox" checked={!!c[p.key]} disabled={busy !== null} onChange={() => toggle(c, p.key)} />{p.label}
                        </label>
                      ))}
                    </div>
                  ) : <p className="m-0 mt-2 text-sm text-[#69707e]">Respond to this connection on <Link href="/coordinator-connections" className="font-semibold text-[#c91355]">Coordinator connections</Link>.</p>}
                </div>
              ))}
            </div>
          )}
          <SupportPersonRecords adding={addingPerson} onAddingChange={setAddingPerson} />
        </section>
      </div>
    </>
  );
}
