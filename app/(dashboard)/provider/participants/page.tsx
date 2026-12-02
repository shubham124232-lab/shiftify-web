"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { FolderOpen, Plus } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { ModalShell, inp } from "@/components/jobs/post/shared";
import { CASE_STATUS_LABEL, type ParticipantCase } from "@/components/provider/participantCase";
import { BRANCH_SERVICE_LINES } from "@/components/provider/branchOptions";

interface BranchOpt { id: string; name: string; isActive: boolean }

const STATUS_BADGE: Record<ParticipantCase["status"], string> = { PENDING: "", ACTIVE: "pd-badge-green", WITHDRAWN: "", ARCHIVED: "" };

const label = "block text-sm font-semibold text-slate-900";

// Provider Participants: private cases an organisation keeps for people it supports (client demo, Nov 2026).
export default function ProviderParticipantsPage() {
  const [cases, setCases] = useState<ParticipantCase[]>([]);
  const [branches, setBranches] = useState<BranchOpt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("ACTIVE_PENDING");
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [draft, setDraft] = useState({ name: "", service: BRANCH_SERVICE_LINES[0] as string, suburb: "", branchId: "" });

  const load = useCallback(() => {
    const qs = new URLSearchParams({ status, ...(search.trim() ? { search: search.trim() } : {}) });
    return api.get<{ cases: ParticipantCase[] }>(`/provider-cases?${qs}`)
      .then((r) => { setCases(r.cases ?? []); setError(null); })
      .catch((e) => setError(e instanceof ApiError ? e.message : "Could not load participants"))
      .finally(() => setLoading(false));
  }, [status, search]);
  useEffect(() => { const t = setTimeout(() => void load(), 200); return () => clearTimeout(t); }, [load]);
  useEffect(() => {
    api.get<{ branches: BranchOpt[] }>("/provider-org/branches")
      .then((r) => setBranches((r.branches ?? []).filter((b) => b.isActive)))
      .catch(() => undefined);
  }, []);

  function openAdd() {
    setFormError(null);
    setDraft({ name: "", service: BRANCH_SERVICE_LINES[0], suburb: "", branchId: branches[0]?.id ?? "" });
    setAdding(true);
  }

  const canSave = !!draft.name.trim() && !!draft.suburb.trim() && !!draft.branchId;

  async function save() {
    if (!canSave) return;
    setSaving(true); setFormError(null);
    try {
      await api.post("/provider-cases", { name: draft.name.trim(), service: draft.service, suburb: draft.suburb.trim(), branchId: draft.branchId });
      setAdding(false);
      await load();
    } catch (e) { setFormError(e instanceof ApiError ? e.message : "Could not save this case"); } finally { setSaving(false); }
  }

  return (
    <div className="pd-workspace">
      <div className="pd-content">
        <div className="pd-breadcrumb">Provider / Participants</div>
        <div className="pd-page-head">
          <div>
            <h1>Participants</h1>
            <p>Manage the people your organisation supports.</p>
          </div>
          <div className="pd-buttons">
            <button type="button" className="pd-btn pd-btn-primary" onClick={openAdd}><Plus />Add participant</button>
          </div>
        </div>
        {error && <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}

        <div className="mb-5 flex flex-wrap gap-3">
          <label className={label}>Search participants
            <input className={`${inp} mt-1 w-full sm:w-72`} value={search} onChange={(e) => setSearch(e.target.value)} /></label>
          <label className={label}>Status
            <select className={`${inp} mt-1 w-full sm:w-56`} value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="ACTIVE_PENDING">Active & pending</option>
              <option value="ACTIVE">Active</option>
              <option value="PENDING">Pending</option>
              <option value="WITHDRAWN">Access withdrawn</option>
              <option value="ARCHIVED">Archived</option>
              <option value="ALL">All</option>
            </select></label>
        </div>

        {adding && (
          <ModalShell title="Add participant" onClose={() => setAdding(false)}>
            <div className="pd-modal-body space-y-4">
              {formError && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{formError}</div>}
              <div className="grid gap-4 sm:grid-cols-2">
                <label className={label}>Display name <span className="text-brand-600">*</span>
                  <input className={`${inp} mt-1 w-full`} value={draft.name} maxLength={60} onChange={(e) => setDraft({ ...draft, name: e.target.value })}  /></label>
                <label className={label}>Service <span className="text-brand-600">*</span>
                  <select className={`${inp} mt-1 w-full`} value={draft.service} onChange={(e) => setDraft({ ...draft, service: e.target.value })}>
                    {BRANCH_SERVICE_LINES.map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
                <label className={label}>Suburb <span className="text-brand-600">*</span>
                  <input className={`${inp} mt-1 w-full`} value={draft.suburb} onChange={(e) => setDraft({ ...draft, suburb: e.target.value })} /></label>
                <label className={label}>Branch <span className="text-brand-600">*</span>
                  <select className={`${inp} mt-1 w-full`} value={draft.branchId} onChange={(e) => setDraft({ ...draft, branchId: e.target.value })}>
                    {branches.length === 0 ? <option value="">No active branches</option> : branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
              </div>
              <p className="m-0 text-sm text-slate-500">Use fictional details. This creates a private pending case, without sending an invitation or granting authority.</p>
            </div>
            <div className="pd-modal-foot">
              <Button variant="outline" onClick={() => setAdding(false)}>Back</Button>
              <Button disabled={saving || !canSave} onClick={() => void save()}>{saving ? "Saving…" : "Save pending case"}</Button>
            </div>
          </ModalShell>
        )}

        {loading ? (
          <div className="pd-quiet-empty">Loading…</div>
        ) : cases.length === 0 ? (
          <div className="pd-grid2">
            <div className="pd-empty">
              <FolderOpen />
              <h3>No matching cases</h3>
              <p>Choose another status or clear the search. New participants can be added to this workspace.</p>
            </div>
          </div>
        ) : (
          <>
          <h2 className="mb-3 text-base font-semibold text-slate-900">Participant cases</h2>
          <div className="pd-grid2">
            {cases.map((c) => (
              <article key={c.id} className="pd-record-card">
                <div className="pd-card-header">
                  <FolderOpen className="pd-icon-plain" />
                  <h2>{c.name}</h2>
                  <span className={`pd-badge ${STATUS_BADGE[c.status]}`}>{CASE_STATUS_LABEL[c.status]}</span>
                </div>
                <p className="pd-card-body">
                  {[c.service, c.branch ?? "No branch", c.owner ?? "No owner"].join(" · ")}
                </p>
                <div className="pd-buttons">
                  <Link href={`/provider/participants/${c.id}`} className="pd-btn pd-btn-sm pd-btn-primary">Open case</Link>
                </div>
              </article>
            ))}
          </div>
          </>
        )}
      </div>
    </div>
  );
}
