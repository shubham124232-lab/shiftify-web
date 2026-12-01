"use client";

// Plan Manager "Team & access" (Plan Manager demo). Staff records with a role and the participant cases they are
// assigned to. These are records only: nobody receives a sign-in from this page yet.
import { useEffect, useState } from "react";
import { Users } from "lucide-react";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { Notice, PmModal, type PmCaseRow } from "@/components/pm/pm-shared";

interface Member { id: string; name: string | null; email: string; memberRole: string; assignedCaseIds: string[]; status: string }

const ROLES: [string, string][] = [["CASE_OFFICER", "Case officer"], ["ADMINISTRATOR", "Administrator"], ["READ_ONLY", "Read-only"]];
const roleLabel = (r: string) => ROLES.find(([v]) => v === r)?.[1] ?? r;

export default function PmTeamPage() {
  const [members, setMembers] = useState<Member[] | null>(null);
  const [cases, setCases] = useState<PmCaseRow[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [editing, setEditing] = useState<Member | "new" | null>(null);
  const [form, setForm] = useState({ name: "", email: "", memberRole: "CASE_OFFICER", assignedCaseIds: [] as string[] });
  const [busy, setBusy] = useState(false);

  const load = () => api.get<{ members: Member[] }>("/team-members").then((r) => setMembers(r.members ?? [])).catch((e) => { setMembers([]); setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not load the team" }); });
  useEffect(() => {
    void load();
    api.get<{ cases: PmCaseRow[] }>("/pm/cases").then((r) => setCases((r.cases ?? []).filter((c) => c.caseId))).catch(() => setCases([]));
  }, []);

  const caseName = (id: string) => cases.find((c) => c.participant.id === id)?.participant.name ?? "Participant";
  function open(m: Member | "new") {
    setEditing(m);
    setForm(m === "new" ? { name: "", email: "", memberRole: "CASE_OFFICER", assignedCaseIds: [] } : { name: m.name ?? "", email: m.email, memberRole: m.memberRole, assignedCaseIds: m.assignedCaseIds });
  }
  async function save() {
    setBusy(true); setMsg(null);
    try {
      if (editing === "new") await api.post("/team-members", { name: form.name || undefined, email: form.email, memberRole: form.memberRole, assignedCaseIds: form.assignedCaseIds });
      else if (editing) await api.patch(`/team-members/${editing.id}`, { memberRole: form.memberRole, assignedCaseIds: form.assignedCaseIds });
      setEditing(null); setMsg({ ok: true, text: "Team access saved." }); void load();
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not save" }); }
    finally { setBusy(false); }
  }
  async function setStatus(m: Member, status: "INVITED" | "DEACTIVATED") {
    setMsg(null);
    try { await api.patch(`/team-members/${m.id}`, { status }); void load(); }
    catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not update" }); }
  }

  return (
    <>
      <PageHeader title="Team & access" description="Invite staff and choose which participant cases each person works on." />
      <div className="ws-page">
        <Notice msg={msg} />
        <section className="pd-panel">
          <div className="pd-panel-head"><h2>Team members</h2><button type="button" className="pd-btn pd-btn-sm pd-btn-primary" onClick={() => open("new")}>Invite staff</button></div>
          <p className="pd-info-banner" style={{ margin: "0 16px 12px" }}>Team records don&apos;t give anyone a sign-in yet. Participant authority still applies to every person.</p>
          {members === null ? <div className="pd-quiet-empty">Loading…</div> : members.length === 0 ? (
            <div className="pd-empty"><Users /><h3>No team members yet</h3><p>Invite case officers, administrators or read-only staff.</p></div>
          ) : (
            <div style={{ padding: "8px 0" }}>{members.map((m) => (
              <article key={m.id} className="pd-request-row">
                <div><div className="pd-row-title"><strong>{m.name || m.email}</strong><span className={m.status === "DEACTIVATED" ? "pd-badge" : "pd-badge pd-badge-urgent"}>{m.status === "DEACTIVATED" ? "Deactivated" : "Invited"}</span></div>
                  <div className="pd-row-meta"><span>{m.email}</span><span>{roleLabel(m.memberRole)}</span><span>{m.assignedCaseIds.length ? m.assignedCaseIds.map(caseName).join(", ") : "No assigned cases"}</span></div></div>
                <div className="pd-row-end"><div className="pd-buttons">
                  {m.status !== "DEACTIVATED" && <button type="button" className="pd-btn pd-btn-sm" onClick={() => open(m)}>Manage access</button>}
                  {m.status === "DEACTIVATED"
                    ? <button type="button" className="pd-btn pd-btn-sm" onClick={() => setStatus(m, "INVITED")}>Reactivate</button>
                    : <button type="button" className="pd-btn pd-btn-sm" onClick={() => setStatus(m, "DEACTIVATED")}>Deactivate</button>}
                </div></div>
              </article>
            ))}</div>
          )}
        </section>
      </div>

      {editing && (
        <PmModal title={editing === "new" ? "Invite staff" : "Manage access"} onClose={() => setEditing(null)}
          footer={<><button type="button" className="pd-btn" onClick={() => setEditing(null)}>Cancel</button><button type="button" className="pd-btn pd-btn-primary" disabled={busy || !form.email} onClick={save}>{busy ? "Saving…" : "Save"}</button></>}>
          {editing === "new" && (
            <div className="grid gap-x-4 sm:grid-cols-2">
              <label className="pd-form-field">Name<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
              <label className="pd-form-field">Work email *<input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
            </div>
          )}
          <label className="pd-form-field">Role
            <select value={form.memberRole} onChange={(e) => setForm({ ...form, memberRole: e.target.value })}>{ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          </label>
          <p className="m-0 mb-2 text-sm font-semibold text-[#17181d]">Assigned cases</p>
          {cases.length === 0 ? <p className="m-0 text-sm text-[#69707e]">Add or connect participant cases first.</p> : (
            <div className="grid gap-1 sm:grid-cols-2">{cases.map((c) => (
              <label key={c.participant.id} className="flex items-center gap-2 text-sm text-[#17181d]">
                <input type="checkbox" checked={form.assignedCaseIds.includes(c.participant.id)}
                  onChange={(e) => setForm({ ...form, assignedCaseIds: e.target.checked ? [...form.assignedCaseIds, c.participant.id] : form.assignedCaseIds.filter((x) => x !== c.participant.id) })} />
                {c.participant.name}
              </label>
            ))}</div>
          )}
        </PmModal>
      )}
    </>
  );
}
