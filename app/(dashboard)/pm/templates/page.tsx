"use client";

// Plan Manager demo "Documents & Templates": Templates (View / edit, Copy text; Create / Edit template popup) and
// Organisation document records (View record; choose a document and record type). Agreements are arranged directly.
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { Notice, PmModal } from "@/components/pm/pm-shared";
import { OpenStoredFile } from "@/components/pm/OpenStoredFile";

type Kind = "MESSAGE_TEMPLATE" | "CHECKLIST" | "ADMIN_NOTE" | "DOCUMENT_RECORD";
interface Item { id: string; kind: Kind; name: string; body: string | null; recordType: string | null; updatedAt: string; createdAt?: string }

const TEMPLATE_KINDS: [Kind, string][] = [["MESSAGE_TEMPLATE", "Message template"], ["CHECKLIST", "Checklist"], ["ADMIN_NOTE", "Administration note"]];
const RECORD_TYPES: [string, string][] = [["ORGANISATION_EVIDENCE", "Organisation evidence"], ["ADMIN_TEMPLATE", "Administration template"], ["OTHER", "Other"]];
const label = (list: [string, string][], v: string | null) => list.find(([k]) => k === v)?.[1] ?? v ?? "";
const fmt = (v: string) => new Date(v).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" });

export default function PmTemplatesPage() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [editing, setEditing] = useState<Item | "new" | null>(null);
  const [viewing, setViewing] = useState<Item | null>(null);
  const [form, setForm] = useState({ kind: "MESSAGE_TEMPLATE" as Kind, name: "", body: "" });
  const [file, setFile] = useState<File | null>(null);
  const [fileKey, setFileKey] = useState(0);
  const [recordType, setRecordType] = useState("ORGANISATION_EVIDENCE");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () => api.get<{ items: Item[] }>("/pm/workspace/items").then((r) => setItems(r.items ?? [])).catch((e) => { setItems([]); setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not load templates" }); });
  useEffect(() => { void load(); }, []);

  function open(i: Item | "new") {
    setErr(null); setEditing(i);
    setForm(i === "new" ? { kind: "MESSAGE_TEMPLATE", name: "", body: "" } : { kind: i.kind, name: i.name, body: i.body ?? "" });
  }
  async function save() {
    if (!form.name.trim() || !form.body.trim()) { setErr("Enter the template name and text."); return; }
    setBusy(true); setErr(null);
    const body = { kind: form.kind, name: form.name.trim(), body: form.body };
    try {
      if (editing === "new") await api.post("/pm/workspace/items", body);
      else if (editing) await api.put(`/pm/workspace/items/${editing.id}`, body);
      setEditing(null); setMsg({ ok: true, text: "Template saved." }); void load();
    } catch (e) { setErr(e instanceof Error ? e.message : "Could not save"); }
    finally { setBusy(false); }
  }
  async function addRecord() {
    if (!file) return;
    setBusy(true); setMsg(null);
    try {
      const { item } = await api.post<{ item: { id: string } }>("/pm/workspace/items", { kind: "DOCUMENT_RECORD", name: file.name.slice(0, 200), recordType });
      const form = new FormData(); form.append("file", file);
      // A record without its file would look complete, so it is removed again when the upload fails.
      try { await api.post(`/pm/workspace/items/${item.id}/file`, form, { headers: { "Content-Type": "multipart/form-data" } }); }
      catch (e) { await api.delete(`/pm/workspace/items/${item.id}`).catch(() => {}); throw e; }
      setFile(null); setFileKey((k) => k + 1); setMsg({ ok: true, text: "Document record added." }); void load();
    }
    catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not add the record" }); }
    finally { setBusy(false); }
  }

  const templates = (items ?? []).filter((i) => i.kind !== "DOCUMENT_RECORD");
  const records = (items ?? []).filter((i) => i.kind === "DOCUMENT_RECORD");
  return (
    <>
      <PageHeader title="Documents & Templates" description="Reusable messages and administrative records. Agreements are arranged directly."
        actions={<button type="button" className="pd-btn pd-btn-primary" onClick={() => open("new")}>Add template</button>} />
      <div className="ws-page">
        <Notice msg={msg} />
        <section className="pd-panel"><div className="pd-panel-head"><h2>Templates</h2></div>
          {items === null ? <div className="pd-quiet-empty">Loading…</div> : templates.length === 0 ? <div className="pd-quiet-empty">Nothing to show yet.</div> : (
            <div className="px-6 pb-4">{templates.map((i) => (
              <div key={i.id} className="flex items-center justify-between gap-3 border-b border-[#eef0f4] py-3 last:border-0">
                <div><strong className="text-sm text-[#17181d]">{i.name}</strong><p className="m-0 text-xs text-[#69707e]">{label(TEMPLATE_KINDS, i.kind)}</p></div>
                <div className="pd-buttons">
                  <button type="button" className="pd-btn pd-btn-sm" onClick={() => open(i)}>View / edit</button>
                  <button type="button" className="pd-btn pd-btn-sm" onClick={() => { void navigator.clipboard?.writeText(i.body ?? ""); setMsg({ ok: true, text: "Template text copied." }); }}>Copy text</button>
                </div>
              </div>
            ))}</div>
          )}
        </section>
        <section className="pd-panel"><div className="pd-panel-head"><h2>Organisation document records</h2></div>
          <div className="px-6 pb-6">
            {records.map((i) => (
              <div key={i.id} className="flex items-center justify-between gap-3 border-b border-[#eef0f4] py-3">
                <div><strong className="text-sm text-[#17181d]">{i.name}</strong><p className="m-0 text-xs text-[#69707e]">{label(RECORD_TYPES, i.recordType)} · {fmt(i.createdAt ?? i.updatedAt)}</p></div>
                <button type="button" className="pd-btn pd-btn-sm" onClick={() => setViewing(i)}>View record</button>
              </div>
            ))}
            <label className="pd-form-field mt-4">Choose document *<input key={fileKey} type="file" accept=".pdf,.jpg,.jpeg,.png,.heic,.heif" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              <small className="font-normal text-[#69707e]">PDF or image. Participant records belong in their case workspace.</small></label>
            <label className="pd-form-field">Record type<select value={recordType} onChange={(e) => setRecordType(e.target.value)}>{RECORD_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
            <button type="button" className="pd-btn" disabled={busy || !file} onClick={addRecord}>Add document record</button>
          </div>
        </section>
      </div>

      {editing && (
        <PmModal title={editing === "new" ? "Create template" : "Edit template"} onClose={() => setEditing(null)}
          footer={<button type="button" className="pd-btn pd-btn-primary" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save template"}</button>}>
          {err && <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
          <label className="pd-form-field">Template name *<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          <label className="pd-form-field">Type<select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as Kind })}>{TEMPLATE_KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          <label className="pd-form-field">Template text *<textarea rows={6} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} /></label>
        </PmModal>
      )}
      {viewing && (
        <PmModal title="Organisation document record" onClose={() => setViewing(null)} footer={null}>
          {[["Filename", viewing.name], ["Type", label(RECORD_TYPES, viewing.recordType)]].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 border-b border-[#eef0f4] py-2.5 text-sm"><span className="text-[#69707e]">{k}</span><span className="font-semibold text-[#17181d]">{v}</span></div>
          ))}
          <OpenStoredFile endpoint={`/pm/workspace/items/${viewing.id}/file`} />
        </PmModal>
      )}
    </>
  );
}
