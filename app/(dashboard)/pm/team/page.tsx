"use client";

// Plan Manager demo "Team & Access": staff table (Person, Role, Assigned cases, Status, Action) with "Invite staff member"
// and "Manage" (Name, Work email, Role, Access status, assigned cases). Records only: nobody receives a sign-in from here yet.
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { PageHeader } from "@/components/dashboard/page-header";
import { Notice, PmModal, type PmCaseRow } from "@/components/pm/pm-shared";

interface Member { id: string; name: string | null; email: string; memberRole: string; assignedCaseIds: string[]; status: string }

const ROLES: [string, string][] = [["CASE_OFFICER", "Case officer"], ["ADMINISTRATOR", "Administrator"], ["READ_ONLY", "Read-only colleague"]];
const STATUSES: [string, string][] = [["INVITED", "Invited"], ["ACTIVE", "Active"], ["DEACTIVATED", "Deactivated"]];
const label = (list: [string, string][], v: string) => list.find(([k]) => k === v)?.[1] ?? v;

export default function PmTeamPage() {
  const { user } = useAuth();
  const [members, setMembers] = useState<Member[] | null>(null);
  const [cases, setCases] = useState<PmCaseRow[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [editing, setEditing] = useState<Member | "new" | null>(null);
  const [form, setForm] = useState({ name: "", email: "", memberRole: "CASE_OFFICER", status: "INVITED", assignedCaseIds: [] as string[] });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () => api.get<{ members: Member[] }>("/team-members").then((r) => setMembers(r.members ?? [])).catch((e) => { setMembers([]); setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not load the team" }); });
  useEffect(() => {
    void load();
    api.get<{ cases: PmCaseRow[] }>("/pm/cases").then((r) => setCases((r.cases ?? []).filter((c) => c.permissionStatus === "APPROVED" && !c.archived))).catch(() => setCases([]));
  }, []);

  const caseName = (id: string) => cases.find((c) => c.participant.id === id)?.participant.name ?? "Participant";
  function open(m: Member | "new") {
    setErr(null); setEditing(m);
    setForm(m === "new" ? { name: "", email: "", memberRole: "CASE_OFFICER", status: "INVITED", assignedCaseIds: [] }
      : { name: m.name ?? "", email: m.email, memberRole: m.memberRole, status: m.status, assignedCaseIds: m.assignedCaseIds });
  }
  async function save() {
    if (!form.name.trim() || !form.email.trim()) { setErr("Enter the name and work email."); return; }
    setBusy(true); setErr(null);
    try {
      if (editing === "new") {
        const r = await api.post<{ member: { id: string } }>("/team-members", { name: form.name.trim(), email: form.email.trim(), memberRole: form.memberRole, assignedCaseIds: form.assignedCaseIds });
        const id = (r as { member?: { id: string } }).member?.id;
        if (id && form.status !== "INVITED") await api.patch(`/team-members/${id}`, { status: form.status });
      } else if (editing) {
        await api.patch(`/team-members/${editing.id}`, { name: form.name.trim(), memberRole: form.memberRole, assignedCaseIds: form.assignedCaseIds, status: form.status });
      }
      setEditing(null); setMsg({ ok: true, text: "Staff access saved." }); void load();
    } catch (e) { setErr(e instanceof Error ? e.message : "Could not save"); }
    finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader title="Team & Access" description="Named staff and assigned participant cases."
        actions={<button type="button" className="pd-btn pd-btn-primary" onClick={() => open("new")}>Invite staff member</button>} />
      <div className="ws-page">
        <Notice msg={msg} />
        <section className="pd-panel"><div className="pd-panel-head"><h2>Staff access</h2></div>
          <div className="overflow-x-auto px-5 pb-5">
            <table className="w-full text-left text-sm">
              <thead><tr className="text-[#69707e]"><th className="p-2">Person</th><th className="p-2">Role</th><th className="p-2">Assigned cases</th><th className="p-2">Status</th><th className="p-2">Action</th></tr></thead>
              <tbody>
                <tr className="border-t border-[#eef0f4]"><td className="p-2"><strong>{user?.name}</strong><br /><span className="text-[#69707e]">{user?.email}</span></td><td className="p-2">Administrator</td><td className="p-2">{cases.map((c) => c.participant.name).join(", ") || "None"}</td><td className="p-2"><span className="pd-badge pd-badge-green">Active</span></td><td className="p-2">Account owner</td></tr>
                {(members ?? []).map((m) => (
                  <tr key={m.id} className="border-t border-[#eef0f4]">
                    <td className="p-2"><strong>{m.name || m.email}</strong><br /><span className="text-[#69707e]">{m.email}</span></td>
                    <td className="p-2">{label(ROLES, m.memberRole)}</td>
                    <td className="p-2">{m.assignedCaseIds.map(caseName).join(", ") || "None"}</td>
                    <td className="p-2"><span className={m.status === "ACTIVE" ? "pd-badge pd-badge-green" : m.status === "DEACTIVATED" ? "pd-badge" : "pd-badge pd-badge-urgent"}>{label(STATUSES, m.status)}</span></td>
                    <td className="p-2"><button type="button" className="pd-btn pd-btn-sm" onClick={() => open(m)}>Manage</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {members === null && <div className="pd-quiet-empty">Loading…</div>}
          </div>
        </section>
        <p className="pd-info-banner">Participant consent and assigned-case access apply to each named staff member. Organisation membership does not automatically grant access to every case.</p>
      </div>

      {editing && (
        <PmModal title={editing === "new" ? "Invite staff member" : "Manage staff access"} onClose={() => setEditing(null)}
          footer={<button type="button" className="pd-btn pd-btn-primary" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save staff access"}</button>}>
          {err && <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
          <label className="pd-form-field">Name *<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          <label className="pd-form-field">Work email *<input type="email" disabled={editing !== "new"} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
          <label className="pd-form-field">Role<select value={form.memberRole} onChange={(e) => setForm({ ...form, memberRole: e.target.value })}>{ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          <label className="pd-form-field">Access status<select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>{STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          {cases.map((c) => (
            <label key={c.participant.id} className="pd-checkline"><input type="checkbox" checked={form.assignedCaseIds.includes(c.participant.id)}
              onChange={(e) => setForm({ ...form, assignedCaseIds: e.target.checked ? [...form.assignedCaseIds, c.participant.id] : form.assignedCaseIds.filter((x) => x !== c.participant.id) })} />{c.participant.name}</label>
          ))}
          <p className="pd-info-banner my-3">Only assigned participant cases and participant-approved permissions are available.</p>
        </PmModal>
      )}
    </>
  );
}
