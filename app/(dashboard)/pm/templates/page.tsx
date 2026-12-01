"use client";

// Plan Manager "Documents & templates" (Plan Manager demo): message templates, checklists, admin notes and
// organisation document records. These are the Plan Manager's own records; nothing here is shared.
import { useEffect, useState } from "react";
import { FileText } from "lucide-react";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { Notice, PmModal } from "@/components/pm/pm-shared";

type Kind = "MESSAGE_TEMPLATE" | "CHECKLIST" | "ADMIN_NOTE" | "DOCUMENT_RECORD";
interface Item { id: string; kind: Kind; name: string; body: string | null; recordType: string | null; updatedAt: string }

const KINDS: [Kind, string][] = [["MESSAGE_TEMPLATE", "Message template"], ["CHECKLIST", "Checklist"], ["ADMIN_NOTE", "Admin note"], ["DOCUMENT_RECORD", "Document record"]];
const RECORD_TYPES: [string, string][] = [["ORGANISATION_EVIDENCE", "Organisation evidence"], ["ADMIN_TEMPLATE", "Administration template"], ["OTHER", "Other"]];
const kindLabel = (k: string) => KINDS.find(([v]) => v === k)?.[1] ?? k;
const empty = { kind: "MESSAGE_TEMPLATE" as Kind, name: "", body: "", recordType: "ORGANISATION_EVIDENCE" };

export default function PmTemplatesPage() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [editing, setEditing] = useState<Item | "new" | null>(null);
  const [form, setForm] = useState(empty);
  const [busy, setBusy] = useState(false);

  const load = () => api.get<{ items: Item[] }>("/pm/workspace/items").then((r) => setItems(r.items ?? [])).catch((e) => { setItems([]); setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not load templates" }); });
  useEffect(() => { void load(); }, []);

  function open(i: Item | "new") {
    setEditing(i);
    setForm(i === "new" ? empty : { kind: i.kind, name: i.name, body: i.body ?? "", recordType: i.recordType ?? "ORGANISATION_EVIDENCE" });
  }
  async function save() {
    setBusy(true); setMsg(null);
    const body = { kind: form.kind, name: form.name, ...(form.body ? { body: form.body } : {}), ...(form.kind === "DOCUMENT_RECORD" ? { recordType: form.recordType } : {}) };
    try {
      if (editing === "new") await api.post("/pm/workspace/items", body);
      else if (editing) await api.put(`/pm/workspace/items/${editing.id}`, body);
      setEditing(null); setMsg({ ok: true, text: "Saved." }); void load();
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not save" }); }
    finally { setBusy(false); }
  }
  async function remove(i: Item) {
    if (!window.confirm(`Delete "${i.name}"? This can't be undone.`)) return;
    try { await api.delete(`/pm/workspace/items/${i.id}`); void load(); }
    catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not delete" }); }
  }

  return (
    <>
      <PageHeader title="Documents & templates" description="Message templates, checklists and organisation document records." />
      <div className="ws-page">
        <Notice msg={msg} />
        {KINDS.map(([kind, label]) => {
          const list = (items ?? []).filter((i) => i.kind === kind);
          return (
            <section key={kind} className="pd-panel">
              <div className="pd-panel-head"><h2>{label}s</h2><button type="button" className="pd-btn pd-btn-sm" onClick={() => { open("new"); setForm({ ...empty, kind }); }}>Add {label.toLowerCase()}</button></div>
              {items === null ? <div className="pd-quiet-empty">Loading…</div> : list.length === 0 ? (
                <div className="pd-empty"><FileText /><h3>No {label.toLowerCase()}s yet</h3></div>
              ) : (
                <div style={{ padding: "8px 0" }}>{list.map((i) => (
                  <article key={i.id} className="pd-request-row">
                    <div><div className="pd-row-title"><strong>{i.name}</strong>{i.recordType && <span className="pd-badge">{RECORD_TYPES.find(([v]) => v === i.recordType)?.[1] ?? i.recordType}</span>}</div>
                      {i.body && <div className="pd-row-meta"><span>{i.body.length > 140 ? `${i.body.slice(0, 140)}…` : i.body}</span></div>}</div>
                    <div className="pd-row-end"><div className="pd-buttons">
                      <button type="button" className="pd-btn pd-btn-sm" onClick={() => open(i)}>Edit</button>
                      <button type="button" className="pd-btn pd-btn-sm" onClick={() => remove(i)}>Delete</button>
                    </div></div>
                  </article>
                ))}</div>
              )}
            </section>
          );
        })}
      </div>

      {editing && (
        <PmModal title={editing === "new" ? `Add ${kindLabel(form.kind).toLowerCase()}` : `Edit ${kindLabel(form.kind).toLowerCase()}`} onClose={() => setEditing(null)}
          footer={<><button type="button" className="pd-btn" onClick={() => setEditing(null)}>Cancel</button><button type="button" className="pd-btn pd-btn-primary" disabled={busy || !form.name.trim()} onClick={save}>{busy ? "Saving…" : "Save"}</button></>}>
          <label className="pd-form-field">Name *<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          {form.kind === "DOCUMENT_RECORD" && (
            <label className="pd-form-field">Record type *
              <select value={form.recordType} onChange={(e) => setForm({ ...form, recordType: e.target.value })}>{RECORD_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            </label>
          )}
          <label className="pd-form-field">{form.kind === "DOCUMENT_RECORD" ? "Notes" : "Text *"}
            <textarea rows={6} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
          </label>
        </PmModal>
      )}
    </>
  );
}
