"use client";

// Participant case workspace panels (SC feature guide, 27 Oct 2026): preferences, private notes and file metadata.
// Visible only to coordinators with current authority for this participant. A filename is not verified evidence,
// and no document content is uploaded here.

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Panel, PrimaryButton, fieldClass, Empty, ErrorNote } from "@/components/coordinator/workspace-ui";

interface CaseNote { id: string; body: string; authorName: string; createdAt: string }
interface CaseFile { id: string; fileName: string; category: string; note: string | null; addedByName: string; createdAt: string }
export interface CaseData { preferences: string; notes: CaseNote[]; files: CaseFile[]; fileCategories: string[] }

const day = (d: string) => new Date(d).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" });

export function useCase(participantId: string) {
  const [data, setData] = useState<CaseData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    if (!participantId) return;
    api.get<{ case: CaseData }>(`/coordinator-cases/${participantId}`).then((r) => setData(r.case)).catch((e) => setError(e instanceof Error ? e.message : "Could not load the case workspace"));
  }, [participantId]);
  useEffect(() => { load(); }, [load]);
  return { data, setData, error, setError };
}

export function PreferencesPanel({ participantId, data, onChange }: { participantId: string; data: CaseData; onChange: (d: CaseData) => void }) {
  const [text, setText] = useState(data.preferences);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { setText(data.preferences); }, [data.preferences]);
  async function save() {
    setBusy(true); setMsg(null);
    try { const r = await api.put<{ case: CaseData }>(`/coordinator-cases/${participantId}/preferences`, { preferences: text }); onChange(r.case); setMsg("Preferences saved."); }
    catch (e) { setMsg(e instanceof Error ? e.message : "Could not save"); }
    finally { setBusy(false); }
  }
  return (
    <Panel title="Support preferences">
      <textarea className={`${fieldClass} h-28 w-full py-2`} value={text} maxLength={4000} onChange={(e) => setText(e.target.value)}
        placeholder="Preferred times, communication, worker preferences, things that help or don't help…" />
      <div className="mt-3 flex items-center gap-3">
        <PrimaryButton disabled={busy || text === data.preferences} onClick={() => void save()}>{busy ? "Saving…" : "Save preferences"}</PrimaryButton>
        {msg && <span className="text-sm text-[#69707e]">{msg}</span>}
      </div>
      <p className="m-0 mt-2 text-xs text-[#69707e]">Private to coordinators with current authority. Not published with requests.</p>
    </Panel>
  );
}

export function NotesPanel({ participantId, data, onChange }: { participantId: string; data: CaseData; onChange: (d: CaseData) => void }) {
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function add() {
    setBusy(true); setErr(null);
    try { const r = await api.post<{ case: CaseData }>(`/coordinator-cases/${participantId}/notes`, { body }); onChange(r.case); setBody(""); }
    catch (e) { setErr(e instanceof Error ? e.message : "Could not add the note"); }
    finally { setBusy(false); }
  }
  return (
    <Panel title="Private notes">
      <textarea className={`${fieldClass} h-24 w-full py-2`} value={body} maxLength={4000} onChange={(e) => setBody(e.target.value)} placeholder="Add a private case note" />
      <div className="mt-3"><PrimaryButton disabled={busy || !body.trim()} onClick={() => void add()}>{busy ? "Adding…" : "Add note"}</PrimaryButton></div>
      {err && <ErrorNote>{err}</ErrorNote>}
      <div className="mt-4 space-y-2">
        {data.notes.length === 0 ? <Empty>No notes yet.</Empty> : data.notes.map((n) => (
          <div key={n.id} className="rounded-lg border border-[#e4e6ed] p-3 text-sm">
            <p className="m-0 whitespace-pre-wrap text-[#17181d]">{n.body}</p>
            <p className="m-0 mt-1 text-xs text-[#69707e]">{n.authorName} · {day(n.createdAt)}</p>
          </div>
        ))}
      </div>
      <p className="m-0 mt-3 text-xs text-[#69707e]">Visible only to authorised coordinators. Never shared with professionals or published.</p>
    </Panel>
  );
}

export function FilesPanel({ participantId, data, onChange }: { participantId: string; data: CaseData; onChange: (d: CaseData) => void }) {
  const [fileName, setFileName] = useState("");
  const [category, setCategory] = useState(data.fileCategories[0] ?? "Other");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function add() {
    setBusy(true); setErr(null);
    try { const r = await api.post<{ case: CaseData }>(`/coordinator-cases/${participantId}/files`, { fileName, category, note }); onChange(r.case); setFileName(""); setNote(""); }
    catch (e) { setErr(e instanceof Error ? e.message : "Could not record the file"); }
    finally { setBusy(false); }
  }
  return (
    <Panel title="Files">
      <p className="m-0 mb-3 text-[13px] text-[#69707e]">Record file details for this case. A filename is not verified evidence, and file content is not uploaded here.</p>
      <div className="grid gap-3 md:grid-cols-3">
        <input className={fieldClass} placeholder="File name" value={fileName} maxLength={200} onChange={(e) => setFileName(e.target.value)} />
        <select className={fieldClass} value={category} onChange={(e) => setCategory(e.target.value)}>{data.fileCategories.map((c) => <option key={c}>{c}</option>)}</select>
        <input className={fieldClass} placeholder="Note (optional)" value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} />
      </div>
      <div className="mt-3"><PrimaryButton disabled={busy || !fileName.trim()} onClick={() => void add()}>{busy ? "Saving…" : "Record file"}</PrimaryButton></div>
      {err && <ErrorNote>{err}</ErrorNote>}
      <div className="mt-4 space-y-2">
        {data.files.length === 0 ? <Empty>No files recorded.</Empty> : data.files.map((f) => (
          <div key={f.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#e4e6ed] p-3 text-sm">
            <span><b className="text-[#17181d]">{f.fileName}</b> <span className="text-[#69707e]">· {f.category}{f.note ? ` · ${f.note}` : ""}</span></span>
            <span className="text-xs text-[#69707e]">{f.addedByName} · {day(f.createdAt)}</span>
          </div>
        ))}
      </div>
    </Panel>
  );
}
