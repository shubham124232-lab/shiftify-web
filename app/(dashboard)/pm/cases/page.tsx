"use client";

// Plan Manager "Participant Cases" (client guide, 5 Nov 2026): search, Add or connect, Open case, Source providers.
// Pending authority doesn't unlock private information or posting.
import { useEffect, useState } from "react";
import Link from "next/link";
import { Plus, FolderOpen } from "lucide-react";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { CaseFields, Notice, PmModal, PERMISSION_STATUS, emptyCaseForm, type CaseForm, type PmCaseRow } from "@/components/pm/pm-shared";

export default function PmCasesPage() {
  const [rows, setRows] = useState<PmCaseRow[] | null>(null);
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState<CaseForm>(emptyCaseForm());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  const load = () => api.get<{ cases: PmCaseRow[] }>("/pm/cases").then((r) => setRows(r.cases ?? [])).catch((e) => { setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not load cases" }); setRows([]); });
  useEffect(() => { void load(); }, []);

  async function connect() {
    setBusy(true); setMsg(null);
    try {
      await api.post("/pm/cases/connect", form);
      setAdding(false); setForm(emptyCaseForm());
      setMsg({ ok: true, text: "Permission request sent. The case stays Pending until the participant approves." });
      await load();
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not send the request" }); }
    finally { setBusy(false); }
  }

  const needle = q.trim().toLowerCase();
  const shown = (rows ?? []).filter((r) => (showArchived || !r.archived) && (!needle || r.participant.name.toLowerCase().includes(needle) || (r.participant.suburb ?? "").toLowerCase().includes(needle)));
  return (
    <>
      <PageHeader title="Participant Cases" description="Authorised participant cases. Pending authority doesn't unlock private information or posting."
        actions={<button type="button" className="pd-btn pd-btn-primary" onClick={() => setAdding(true)}><Plus />Add or connect</button>} />
      <div className="ws-page">
        <Notice msg={msg} />
        <section className="pd-panel">
          <div className="pd-toolbar">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search participant or suburb" aria-label="Search cases" />
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />Show archived</label>
          </div>
          <div className="pd-panel-head"><h2>Cases</h2></div>
          {rows === null ? <div className="pd-quiet-empty">Loading…</div> : shown.length === 0 ? (
            <div className="pd-empty"><FolderOpen /><h3>No participant cases yet</h3><p>Add or connect an existing participant. New accounts never inherit another organisation&apos;s cases.</p></div>
          ) : (
            <div style={{ padding: "8px 0" }}>
              {shown.map((r) => {
                const st = PERMISSION_STATUS[r.permissionStatus] ?? PERMISSION_STATUS.PENDING;
                const approved = r.permissionStatus === "APPROVED";
                return (
                  <article key={r.connectionId} className="pd-request-row">
                    <div>
                      <div className="pd-row-title"><strong>{r.participant.name}</strong><span className={st.cls}>{st.label}</span>{r.archived && <span className="pd-badge">Archived</span>}</div>
                      <div className="pd-row-meta">
                        {r.participant.suburb && <span>{r.participant.suburb}</span>}
                        {approved && r.fundingRoute && <span>{r.fundingRoute}</span>}
                        <span>{r.openReferrals} open referral{r.openReferrals === 1 ? "" : "s"}</span>
                        {approved && <span>{r.approvedPermissions.length} permission{r.approvedPermissions.length === 1 ? "" : "s"} approved</span>}
                      </div>
                    </div>
                    <div className="pd-row-end"><div className="pd-buttons">
                      <Link href={`/pm/cases/${r.participant.id}`} className="pd-btn pd-btn-md">Open case</Link>
                      {approved && r.approvedPermissions.includes("SOURCE") && <Link href={`/referrals/post?participant=${r.participant.id}`} className="pd-btn pd-btn-md pd-btn-primary">Source providers</Link>}
                    </div></div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
      {adding && (
        <PmModal title="Add or connect a participant" subtitle="Send an email permission request with the permissions you need." onClose={() => setAdding(false)}
          footer={<><button type="button" className="pd-btn" onClick={() => setAdding(false)}>Cancel</button><button type="button" className="pd-btn pd-btn-primary" disabled={busy || !form.email?.trim()} onClick={connect}>{busy ? "Sending…" : "Send permission request"}</button></>}>
          <CaseFields form={form} set={setForm} withEmail />
        </PmModal>
      )}
    </>
  );
}
