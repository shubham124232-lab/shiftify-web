"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Building2, Plus } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { PlanCapacityDialog } from "@/components/provider/PlanCapacityDialog";
import { OrgCapacityBar } from "@/components/provider/OrgCapacityBar";
import { ModalShell, inp } from "@/components/jobs/post/shared";
import { BRANCH_SERVICE_LINES } from "@/components/provider/branchOptions";
import { ProviderAreaTabs } from "@/components/provider/ProviderAreaTabs";
import { PROVIDER_EXTRAS } from "@/lib/feature-flags";
import { clearDraft, loadDraft, saveDraft } from "@/components/provider/providerDraft";

export interface BranchRow {
  id: string;
  name: string;
  region: string | null;
  timezone: string | null;
  managerUserId: string | null;
  managerName: string | null;
  serviceLines: string[];
  address?: string | null;
  escalationContact?: string | null;
  contact?: string | null;
  serviceRadiusKm?: number | null;
  isActive: boolean;
  _count: { administrators: number; workerLinks: number };
}

interface Administrator { id: string; user: { id: string; name: string; email: string }; branches?: { id: string; name: string }[] }
interface TeamPerson { id: string; workerUserId: string; name: string; branch: { id: string; name: string } }

const TIMEZONES = [
  "Australia/Sydney", "Australia/Melbourne", "Australia/Brisbane", "Australia/Adelaide",
  "Australia/Perth", "Australia/Darwin", "Australia/Hobart",
];

interface Draft { name: string; region: string; address: string; timezone: string; managerUserId: string; serviceLines: string[]; escalationContact: string }
const EMPTY: Draft = { name: "", region: "", address: "", timezone: "Australia/Sydney", managerUserId: "", serviceLines: [], escalationContact: "" };

export default function ProviderBranchesPage() {
  const [branches, setBranches] = useState<BranchRow[]>([]);
  const [admins, setAdmins] = useState<Administrator[]>([]);
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [limitMessage, setLimitMessage] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  // Deactivate goes straight to the server; if the Branch still has active work it refuses and that is shown in its own popup.
  const [notice, setNotice] = useState<string | null>(null);
  const [activeWork, setActiveWork] = useState<{ branch: BranchRow; message: string } | null>(null);
  const [transferTo, setTransferTo] = useState("");
  const [people, setPeople] = useState<TeamPerson[]>([]);
  const [assigning, setAssigning] = useState<BranchRow | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());

  const load = useCallback(() => {
    return Promise.all([
      api.get<{ branches: BranchRow[] }>("/provider-org/branches"),
      api.get<{ administrators: Administrator[] }>("/provider-org/administrators"),
      api.get<{ teamMembers: TeamPerson[] }>("/provider-org/team-members").catch(() => ({ teamMembers: [] as TeamPerson[] })),
    ])
      .then(([b, a, t]) => {
        setBranches(b.branches ?? []);
        setAdmins(a.administrators ?? []);
        setPeople(t.teamMembers ?? []);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : "Could not load your branches"))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => { load(); }, [load]);

  function handleError(e: unknown) {
    if (e instanceof ApiError && (e.code === "SUBSCRIPTION_LIMIT" || e.code === "SUBSCRIPTION_REQUIRED")) {
      setLimitMessage(e.message);
    } else {
      setError(e instanceof ApiError ? e.message : "Something went wrong");
    }
  }

  function startEdit(b: BranchRow | null) {
    setError(null); setLimitMessage(null); setNotice(null);
    if (!b) { setDraft({ ...EMPTY, managerUserId: user?.id ?? "" }); setEditing("new"); void loadDraft<Draft>("BRANCH").then((d) => { if (d) setDraft({ ...EMPTY, ...d }); }); return; }
    setDraft({
      name: b.name, region: b.region ?? "", address: b.address ?? "", timezone: b.timezone ?? "Australia/Sydney",
      managerUserId: b.managerUserId ?? "", serviceLines: b.serviceLines, escalationContact: b.escalationContact ?? "",
    });
    setEditing(b.id);
    void loadDraft<Draft>("BRANCH", b.id).then((d) => { if (d) setDraft({ ...EMPTY, ...d }); });
  }

  async function keepDraft() {
    try { await saveDraft("BRANCH", draft, editing === "new" ? "new" : String(editing)); setEditing(null); setNotice("Draft saved."); }
    catch (e) { handleError(e); }
  }

  const canSave = !!draft.name.trim() && !!draft.region.trim() && draft.serviceLines.length > 0;

  async function save() {
    if (!canSave) return;
    setSaving(true); setError(null); setLimitMessage(null);
    const body = {
      name: draft.name.trim(),
      region: draft.region.trim() || undefined,
      address: draft.address.trim() || null,
      escalationContact: draft.escalationContact.trim() || null,
      timezone: draft.timezone || undefined,
      managerUserId: draft.managerUserId || null,
      serviceLines: draft.serviceLines,
    };
    try {
      if (editing === "new") await api.post("/provider-org/branches", body);
      else await api.patch(`/provider-org/branches/${editing}`, body);
      void clearDraft("BRANCH", editing === "new" ? "new" : String(editing));
      setEditing(null);
      setRefresh((n) => n + 1);
      await load();
    } catch (e) { handleError(e); } finally { setSaving(false); }
  }

  async function setActive(b: BranchRow, isActive: boolean, transferToBranchId?: string) {
    setBusyId(b.id); setError(null);
    try {
      await api.patch(`/provider-org/branches/${b.id}`, { isActive, ...(transferToBranchId ? { transferToBranchId } : {}) });
      setActiveWork(null); setTransferTo("");
      if (!isActive) setNotice("Branch deactivated.");
      await load();
    } catch (e) {
      if (!isActive && e instanceof ApiError && e.code === "BRANCH_HAS_ACTIVE_WORK") setActiveWork({ branch: b, message: e.message });
      else handleError(e);
    } finally { setBusyId(null); }
  }

  function startAssign(b: BranchRow) {
    setPicked(new Set(people.filter((p) => p.branch.id === b.id).map((p) => p.id)));
    setAssigning(b);
  }

  // Moves people between Branches: those ticked join this Branch; those unticked who were here are left where they are (move them from the other Branch).
  async function saveAssign() {
    if (!assigning) return;
    setSaving(true); setError(null);
    try {
      const toMove = people.filter((p) => picked.has(p.id) && p.branch.id !== assigning.id);
      // Team = worker links: link the worker to this Branch, then remove the old link.
      await Promise.all(toMove.map(async (p) => {
        await api.post("/provider-org/worker-links", { workerUserId: p.workerUserId, branchId: assigning.id });
        await api.del(`/provider-org/worker-links/${p.id}`);
      }));
      setAssigning(null);
      await load();
    } catch (e) { handleError(e); } finally { setSaving(false); }
  }

  const label = "block text-sm font-semibold text-slate-900";

  return (
    <div className="pd-workspace">
      <div className="pd-content">
        <div className="pd-breadcrumb">Provider / Branches</div>
        <div className="pd-page-head">
          <ProviderAreaTabs />
          <div>
            <h1>Branch workspaces</h1>
            <p>An operational office, hub or team — not every shift address.</p>
          </div>
          <div className="pd-buttons">
            <button type="button" className="pd-btn pd-btn-primary" onClick={() => startEdit(null)}><Plus />Add Branch</button>
          </div>
        </div>
        {error && <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
        {limitMessage && <PlanCapacityDialog message={limitMessage} onClose={() => setLimitMessage(null)} />}
        {notice && <div className="pd-notice mb-4">{notice}</div>}
        <OrgCapacityBar kind="branches" refreshKey={refresh} />

        {editing && (
          <ModalShell title="Branch workspace" subtitle={editing === "new" ? undefined : "Edit existing record"} onClose={() => setEditing(null)}>
            <ol className="pd-steps"><li className="pd-step active">1. Branch workspace</li></ol>
            <div className="pd-modal-body space-y-4">
              <div className="pd-form-title">
                <h3>Branch workspace</h3>
                <p className="m-0 mt-2 text-sm text-slate-500">An operational group, office or service hub.</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className={label}>Branch name <span className="text-brand-600">*</span>
                  <input className={`${inp} mt-1 w-full`} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="e.g. Parramatta" /></label>
                <label className={label}>Coverage area <span className="text-brand-600">*</span>
                  <input className={`${inp} mt-1 w-full`} value={draft.region} onChange={(e) => setDraft({ ...draft, region: e.target.value })} placeholder="e.g. Western Sydney" /></label>
                <label className={label}>Operational base
                  <input className={`${inp} mt-1 w-full`} value={draft.address} onChange={(e) => setDraft({ ...draft, address: e.target.value })} placeholder="Office or hub address (internal only)" /></label>
                <label className={label}>Timezone
                  <select className={`${inp} mt-1 w-full`} value={draft.timezone} onChange={(e) => setDraft({ ...draft, timezone: e.target.value })}>
                    {TIMEZONES.map((t) => <option key={t} value={t}>{t}</option>)}</select></label>
                <label className={label}>Branch manager
                  <select className={`${inp} mt-1 w-full`} value={draft.managerUserId} onChange={(e) => setDraft({ ...draft, managerUserId: e.target.value })}>
                    {user && <option value={user.id}>{user.name} (Owner)</option>}
                    {admins.map((a) => <option key={a.id} value={a.user.id}>{a.user.name}</option>)}</select></label>
              </div>
              <div>
                <p className="m-0 text-sm font-semibold text-slate-900">Service lines <span className="text-brand-600">*</span></p>
                <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
                  {[...BRANCH_SERVICE_LINES, ...draft.serviceLines.filter((x) => !(BRANCH_SERVICE_LINES as readonly string[]).includes(x))].map((line) => {
                    const on = draft.serviceLines.includes(line);
                    return (
                      <label key={line} className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                        <input type="checkbox" checked={on} onChange={() => setDraft({ ...draft, serviceLines: on ? draft.serviceLines.filter((x) => x !== line) : [...draft.serviceLines, line] })} />
                        {line}
                      </label>
                    );
                  })}
                </div>
              </div>
              <label className={label}>Escalation contact
                <input className={`${inp} mt-1 w-full`} value={draft.escalationContact} onChange={(e) => setDraft({ ...draft, escalationContact: e.target.value })} placeholder="Who to call when something goes wrong (name and phone)" /></label>
            </div>
            <div className="pd-modal-foot">
              <Button variant="outline" disabled={saving} onClick={() => void keepDraft()}>Save draft</Button>
              <div className="flex items-center gap-3">
                <span className="text-xs text-slate-500">1 of 1</span>
                <Button disabled={saving || !canSave} onClick={save}>{saving ? "Saving…" : editing === "new" ? "Save and continue" : "Save changes"}</Button>
              </div>
            </div>
          </ModalShell>
        )}

        {activeWork && (
          <ModalShell title="Branch has active work" onClose={() => { setActiveWork(null); setTransferTo(""); }}>
            <div className="space-y-3 px-6 py-5">
              <p className="m-0 text-sm text-slate-600">Transfer active requests and assignments before deactivating {activeWork.branch.name}. History and ownership must remain accessible.</p>
              {PROVIDER_EXTRAS.branchWorkTransfer && <>
              <p className="m-0 text-xs text-slate-500">{activeWork.message}</p>
              <label className={label}>Transfer to
                <select className={`${inp} mt-1 w-full`} value={transferTo} onChange={(e) => setTransferTo(e.target.value)}>
                  <option value="">Choose a Branch</option>
                  {branches.filter((x) => x.isActive && x.id !== activeWork.branch.id).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select></label>
              </>}
            </div>
            <div className="pd-modal-foot">
              <Link href="/jobs/my"><Button variant="outline">View Branch requests</Button></Link>
              {PROVIDER_EXTRAS.branchWorkTransfer && <Button disabled={!transferTo || busyId === activeWork.branch.id} onClick={() => void setActive(activeWork.branch, false, transferTo)}>Transfer and deactivate</Button>}
            </div>
          </ModalShell>
        )}
        {assigning && (
          <ModalShell title={`Assign Team to ${assigning.name}`} subtitle="Tick the Team Members who work from this Branch." onClose={() => setAssigning(null)}>
            <div className="pd-modal-body space-y-2">
              {people.length === 0 ? <p className="m-0 text-sm text-slate-500">No internal Team Members yet. Add one from Team Availability.</p> : people.map((p) => (
                <label key={p.id} className="flex cursor-pointer items-center gap-3 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700">
                  <input type="checkbox" checked={picked.has(p.id)} onChange={() => setPicked((s) => { const n = new Set(s); if (n.has(p.id)) n.delete(p.id); else n.add(p.id); return n; })} />
                  <span className="font-semibold text-slate-900">{p.name}</span>
                  <span className="ml-auto text-xs text-slate-500">{p.branch.name}</span>
                </label>
              ))}
            </div>
            <div className="pd-modal-foot">
              <Button variant="outline" onClick={() => setAssigning(null)}>Cancel</Button>
              <Button disabled={saving} onClick={() => void saveAssign()}>{saving ? "Saving…" : "Save team"}</Button>
            </div>
          </ModalShell>
        )}

        {loading ? (
          <div className="pd-quiet-empty">Loading…</div>
        ) : branches.length === 0 ? (
          <div className="pd-grid2">
            <div className="pd-empty">
              <Building2 />
              <h3>No branches yet</h3>
              <p>Add your first Branch to organise your team and administrators.</p>
            </div>
          </div>
        ) : (
          <div className="pd-grid2">
            {branches.map((b) => (
              <article key={b.id} className="pd-record-card">
                <div className="pd-card-header">
                  <Building2 className="pd-icon-plain" />
                  <h2>{b.name}</h2>
                  <span className={`pd-badge ${b.isActive ? "pd-badge-green" : ""}`}>{b.isActive ? "Active" : "Inactive"}</span>
                </div>
                <p className="pd-card-body">
                  {b.region || "No coverage area set"}<br />
                  {b.timezone ?? "Australia/Sydney"}<br />
                  Manager: {b.managerName ?? "Not set"}
                </p>
                {b.serviceLines.length > 0 && (
                  <div className="pd-tags">
                    {b.serviceLines.map((s) => <span key={s} className="pd-badge">{s}</span>)}
                  </div>
                )}
                <div className="pd-buttons">
                  <button type="button" className="pd-btn pd-btn-sm" onClick={() => startEdit(b)}>Edit Branch</button>
                  <button type="button" className="pd-btn pd-btn-sm" disabled={busyId === b.id} onClick={() => void setActive(b, !b.isActive)}>
                    {b.isActive ? "Deactivate" : "Activate"}
                  </button>
                  <Link href={`/provider/branches/${b.id}`} className="pd-btn pd-btn-sm pd-btn-primary">Open workspace</Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
