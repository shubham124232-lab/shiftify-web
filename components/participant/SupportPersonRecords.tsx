"use client";

// Participant demo "Add a support person": the participant's own record of who helps them and what they chose to
// allow. These records are not linked to an account and give nobody sign-in access.
import { PmModal } from "@/components/pm/pm-shared";
import { useEffect, useState } from "react";
import { UserCheck } from "lucide-react";
import { api } from "@/lib/api";

interface SupportPerson { id: string; name: string; role: string; permissions: string[]; status: "ACTIVE" | "WITHDRAWN"; withdrawnAt: string | null }

const ROLES: [string, string][] = [
  ["SUPPORT_COORDINATOR", "Support Coordinator"], ["PLAN_MANAGER", "Plan Manager"],
  ["AUTHORISED_REPRESENTATIVE", "Authorised representative"], ["FAMILY_OTHER", "Family / other"],
];
const PERMISSIONS: [string, string][] = [
  ["VIEW_SUPPORT_INFO", "View support information"], ["POST_REQUESTS", "Post requests"], ["REVIEW_RESPONSES", "Review responses"],
  ["MESSAGE_PROFESSIONALS", "Message professionals"], ["CONFIRM_SUPPORT", "Confirm support"], ["MANAGE_UPCOMING", "Manage upcoming support"],
];
const label = (list: [string, string][], v: string) => list.find(([k]) => k === v)?.[1] ?? v;

export function SupportPersonRecords({ adding, onAddingChange }: { adding: boolean; onAddingChange: (v: boolean) => void }) {
  const [people, setPeople] = useState<SupportPerson[] | null>(null);
  const [form, setForm] = useState({ name: "", role: "FAMILY_OTHER", permissions: [] as string[] });
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = () => api.get<{ supportPersons: SupportPerson[] }>("/support-persons").then((r) => setPeople(r.supportPersons ?? [])).catch((e) => { setPeople([]); setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not load support people" }); });
  useEffect(() => { void load(); }, []);

  async function run(key: string, fn: () => Promise<unknown>, ok: string) {
    setBusy(key); setMsg(null);
    try { await fn(); setMsg({ ok: true, text: ok }); await load(); }
    catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "That didn't work" }); }
    finally { setBusy(null); }
  }
  const add = () => run("add", async () => {
    await api.post("/support-persons", form);
    setForm({ name: "", role: "FAMILY_OTHER", permissions: [] });
    onAddingChange(false);
  }, "Support person added.");

  return (
    <div className="p-6 pt-4">
      {msg && <p className={`mb-4 rounded-md border px-4 py-3 text-sm ${msg.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-700"}`}>{msg.text}</p>}
      {adding && (
        <PmModal title="Add a support person" onClose={() => onAddingChange(false)}
          footer={<>
            <button type="button" className="pd-btn pd-btn-primary" disabled={busy !== null || !form.name.trim()} onClick={add}>{busy === "add" ? "Saving…" : "Save permission record"}</button>
            <button type="button" className="pd-btn" onClick={() => onAddingChange(false)}>Close</button>
          </>}>
          {msg && !msg.ok && <p role="alert" className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{msg.text}</p>}
          <label className="pd-form-field">Name *<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          <label className="pd-form-field">Role *
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>{ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          </label>
          <h3 className="m-0 mb-2 text-sm font-bold text-[#17181d]">What may this person help with?</h3>
          <div className="mb-3 grid gap-1 sm:grid-cols-2">{PERMISSIONS.map(([v, l]) => (
            <label key={v} className="flex items-center gap-2 text-sm text-[#17181d]">
              <input type="checkbox" checked={form.permissions.includes(v)} onChange={(e) => setForm({ ...form, permissions: e.target.checked ? [...form.permissions, v] : form.permissions.filter((x) => x !== v) })} />{l}
            </label>
          ))}</div>
          <p className="pd-info-banner">This is your own record. It does not give another account access.</p>
        </PmModal>
      )}
      {people === null ? <div className="pd-quiet-empty">Loading…</div> : people.length === 0 ? (
        !adding && <div className="pd-empty"><UserCheck /><h3>No support people recorded</h3><p>Add the people who help you and choose what they may help with.</p></div>
      ) : (
        <div className="space-y-3">{people.map((p) => (
          <div key={p.id} className="rounded-xl border border-[#e4e6ed] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span><strong className="text-[15px] text-[#17181d]">{p.name}</strong><span className="ml-2 text-sm text-[#69707e]">{label(ROLES, p.role)}</span></span>
              <span className={`pd-badge ${p.status === "ACTIVE" ? "pd-badge-green" : ""}`}>{p.status === "ACTIVE" ? "Active" : "Access withdrawn"}</span>
            </div>
            <p className="m-0 mt-2 text-sm text-[#17181d]">{p.permissions.length ? p.permissions.map((x) => label(PERMISSIONS, x)).join(" · ") : "No permissions chosen"}</p>
            <div className="pd-buttons mt-3">
              {p.status === "ACTIVE"
                ? <button type="button" className="pd-btn pd-btn-sm" disabled={busy !== null} onClick={() => run(p.id, () => api.patch(`/support-persons/${p.id}/withdraw`, {}), "Access withdrawn.")}>Withdraw access</button>
                : <button type="button" className="pd-btn pd-btn-sm" disabled={busy !== null} onClick={() => run(p.id, () => api.delete(`/support-persons/${p.id}`), "Record removed.")}>Remove record</button>}
            </div>
          </div>
        ))}</div>
      )}
    </div>
  );
}
