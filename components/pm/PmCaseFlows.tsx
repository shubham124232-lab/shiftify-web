"use client";

// Plan Manager demo case popups shared by Participant Cases and the dashboard: "Add or connect a participant"
// (Connect existing participant / Add authorised case, then the case form) and "Basic membership is required".
import { useState } from "react";
import Link from "next/link";
import { api, ApiError } from "@/lib/api";
import { CaseFields, PmModal, PERMISSION_STATUS, caseBody, caseFormError, emptyCaseForm, type CaseForm, type CaseMode, type PmCaseRow } from "@/components/pm/pm-shared";

export function caseStatus(r: Pick<PmCaseRow, "permissionStatus" | "archived" | "managed">) {
  if (r.archived) return { label: "Archived", cls: "pd-badge" };
  if (r.managed) return { label: "Managed", cls: "pd-badge pd-badge-green" };
  return PERMISSION_STATUS[r.permissionStatus] ?? PERMISSION_STATUS.PENDING;
}

export function BasicRequired({ onClose }: { onClose: () => void }) {
  return (
    <PmModal title="Basic membership is required" onClose={onClose} footer={<Link href="/subscription" className="pd-btn pd-btn-primary">View Basic membership</Link>}>
      <p className="m-0 text-sm text-[#555a68]">Activate Basic to create new referrals and professional connections. Existing authorised cases, conversations and connection records remain accessible.</p>
    </PmModal>
  );
}

/** "Add or connect a participant" choice, then the demo case form. Shared with the dashboard's "Add participant". */
export function AddParticipantFlow({ onClose, onSaved }: { onClose: () => void; onSaved: (text: string) => void }) {
  const [mode, setMode] = useState<CaseMode | null>(null);
  const [form, setForm] = useState<CaseForm>(emptyCaseForm());
  const [err, setErr] = useState<string | null>(null);
  const [basic, setBasic] = useState(false);
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!mode) return;
    const problem = caseFormError(form, mode);
    if (problem) { setErr(problem); return; }
    setBusy(true); setErr(null);
    try {
      await api.post(mode === "existing" ? "/pm/cases/connect" : "/pm/cases/managed", caseBody(form, mode));
      onSaved(mode === "existing" ? "Permission request sent. The case stays Pending until the participant approves." : "Authorised case saved.");
    } catch (e) {
      if (e instanceof ApiError && (e.code === "SUBSCRIPTION_REQUIRED" || e.code === "SUBSCRIPTION_LIMIT")) setBasic(true);
      else setErr(e instanceof Error ? e.message : "Could not save the case");
    } finally { setBusy(false); }
  }

  if (basic) return <BasicRequired onClose={onClose} />;
  if (!mode) return (
    <PmModal title="Add or connect a participant" onClose={onClose} footer={null}>
      <div className="grid gap-3 sm:grid-cols-2">
        <button type="button" className="pd-btn" onClick={() => setMode("existing")}>Connect existing participant</button>
        <button type="button" className="pd-btn" onClick={() => setMode("managed")}>Add authorised case</button>
      </div>
    </PmModal>
  );
  return (
    <PmModal wide title={mode === "existing" ? "Connect an existing participant" : "Add an authorised participant case"} onClose={onClose}
      footer={<button type="button" className="pd-btn pd-btn-primary" disabled={busy} onClick={save}>{busy ? "Saving…" : mode === "existing" ? "Send email permission request" : "Save authorised case"}</button>}>
      {err && <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
      <CaseFields form={form} set={setForm} mode={mode} />
    </PmModal>
  );
}
