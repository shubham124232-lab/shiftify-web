"use client";

import { useState, useEffect, useRef, Fragment } from "react";
import { api, http } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { PageHeader } from "@/components/dashboard/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ProviderDocuments } from "@/components/provider/ProviderDocuments";
import {
  WorkspacePage, Panel, FilterBar, fieldClass, Chip, Empty, ErrorNote, OutlineButton, PrimaryButton,
} from "@/components/coordinator/workspace-ui";
import { ParticipantDocumentsPage } from "@/components/participant/ParticipantAccountPages";
import { WorkerDocumentsChecks } from "@/components/checks/WorkerChecksScreens";

interface Doc {
  id: string;
  docType: string;
  fileName: string;
  status: "PENDING" | "UPLOADED" | "VERIFIED" | "REJECTED";
  uploadedAt: string;
  issueDate: string | null;
  expiryDate: string | null;
  rejectionReason: string | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

// SW doc Window 46 — group the list: Expiring soon / Current / Expired (typed dates, information only).
const DOC_GROUPS = ["Expiring soon", "Current", "Expired"] as const;
function docGroup(d: Doc): (typeof DOC_GROUPS)[number] {
  if (d.expiryDate) {
    const daysLeft = Math.ceil((new Date(d.expiryDate).getTime() - Date.now()) / DAY_MS);
    if (daysLeft < 0) return "Expired";
    if (daysLeft <= 30) return "Expiring soon";
  }
  return "Current";
}

function expiryInfo(expiryDate: string | null): { label: string; bg: string; color: string } | null {
  if (!expiryDate) return null;
  const daysLeft = Math.ceil((new Date(expiryDate).getTime() - Date.now()) / DAY_MS);
  if (daysLeft < 0) return { label: "Expired", bg: "var(--td-pink-tint)", color: "var(--td-pink-hover)" };
  if (daysLeft <= 30) return { label: `Expires in ${daysLeft}d`, bg: "var(--td-grey)", color: "var(--td-ink-800)" };
  return null;
}

const DOC_TYPES = [
  { value: "PHOTO_ID",       label: "Photo ID" },
  { value: "NDIS_SCREENING", label: "NDIS Worker Screening" },
  { value: "POLICE_CHECK",   label: "Police check" },
  { value: "WWCC",           label: "Working With Children Check" },
  { value: "FIRST_AID",      label: "First Aid" },
  { value: "CPR",            label: "CPR" },
  { value: "MANUAL_HANDLING", label: "Manual handling" },
  { value: "MEDICATION_COMPETENCY", label: "Medication competency" },
  { value: "QUALIFICATION_CERTIFICATE", label: "Qualification" },
  { value: "PUBLIC_LIABILITY_INSURANCE", label: "Public Liability Insurance" },
  { value: "OTHER",          label: "Other" },
];

const PROVIDER_DOC_TYPES = [
  { value: "PUBLIC_LIABILITY_INSURANCE", label: "Public Liability Insurance" },
  { value: "PROFESSIONAL_INDEMNITY",     label: "Professional Indemnity Insurance" },
  { value: "NDIS_AUDIT",                 label: "NDIS Provider Registration Certificate" },
  { value: "WORKERS_COMP",               label: "Workers Compensation Insurance" },
  { value: "ABN_CONFIRMATION",           label: "ABN / business evidence" },
  { value: "BUSINESS_ADDRESS_EVIDENCE",  label: "Business address evidence" },
  { value: "CONTACT_IDENTITY_EVIDENCE",  label: "Administrator identity evidence" },
  { value: "POLICIES_PROCEDURES",        label: "Policies and procedures" },
  { value: "OTHER",                      label: "Other Document" },
];
const PROVIDER_REQUIRED = ["PUBLIC_LIABILITY_INSURANCE", "PROFESSIONAL_INDEMNITY", "NDIS_AUDIT"];
const WORKER_REQUIRED = ["NDIS_SCREENING", "POLICE_CHECK", "WWCC", "FIRST_AID"];
const ALL_LABELS = [...DOC_TYPES, ...PROVIDER_DOC_TYPES];

const STATUS_STYLE: Record<string, { bg: string; color: string; label: string }> = {
  UPLOADED:  { bg: "var(--td-grey)", color: "var(--td-ink-700)", label: "Uploaded" },
  VERIFIED:  { bg: "var(--td-grey)", color: "var(--td-ink-700)", label: "Uploaded" },
  PENDING:   { bg: "var(--td-grey)", color: "var(--td-ink-700)", label: "Uploaded" },
  REJECTED:  { bg: "var(--td-grey)", color: "var(--td-ink-700)", label: "Uploaded" },
};

export default function DocumentsRoute() {
  const { activeRole, user } = useAuth();
  const [upload, setUpload] = useState(false);
  useEffect(() => { setUpload(new URLSearchParams(window.location.search).has("upload")); }, []);
  if (activeRole === "PARTICIPANT") return <ParticipantDocumentsPage />;
  // Support Worker demo "Documents & Checks"; "Add document" (?upload=1) opens the upload page to add evidence.
  if (activeRole === "SUPPORT_WORKER" && user?.accountType !== "MANAGED" && !upload) return <WorkerDocumentsChecks />;
  return activeRole === "PROVIDER" ? <ProviderDocuments /> : <DocumentsPage />;
}

function DocModal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 px-4 backdrop-blur-[2px]" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} className="w-full max-w-[520px] rounded-xl bg-white shadow-xl" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-[#e4e6ed] px-6 py-4">
          <h2 className="m-0 text-lg font-bold text-slate-900">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-8 w-8 place-items-center rounded-lg border border-[#e4e6ed] text-slate-600 hover:bg-slate-50">×</button>
        </div>
        <div className="space-y-4 p-6">{children}</div>
      </div>
    </div>
  );
}

function DocumentsPage() {
  const { activeRole } = useAuth();
  const isProvider = activeRole === "PROVIDER";
  const isWorker = activeRole === "SUPPORT_WORKER" || isProvider;
  const docTypes = isProvider ? PROVIDER_DOC_TYPES : DOC_TYPES;
  const requiredTypes = isProvider ? PROVIDER_REQUIRED : WORKER_REQUIRED;
  const [docs,     setDocs]     = useState<Doc[]>([]);
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [pickedType, setSelType] = useState("");
  // The role can load after first render, so fall back to the first type that role may upload.
  const selType = docTypes.some(t => t.value === pickedType) ? pickedType : docTypes[0].value;
  const [expiryDate, setExpiryDate] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [pickedFile, setPickedFile] = useState<File | null>(null);
  const [viewDoc, setViewDoc] = useState<Doc | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  function load() {
    setLoading(true);
    api.get<{ documents: Doc[] }>("/users/me/documents")
      .then(r => setDocs(r.documents ?? []))
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }

  useEffect(() => { load(); }, []);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    await uploadFile(file);
  }

  async function uploadFile(file: File): Promise<boolean> {
    setUploading(true);
    setError(null);
    try {
      // Try R2 presign → upload → register; fall back to multipart POST if R2 not configured
      let presignOk = false;
      try {
        const presign = await api.get<{ uploadUrl: string; fileKey: string; publicUrl: string }>(
          `/upload/presign?category=compliance&fileName=${encodeURIComponent(file.name)}&contentType=${encodeURIComponent(file.type)}`
        );
        await fetch(presign.uploadUrl, { method: "PUT", body: file, headers: { "Content-Type": file.type } });
        await api.post("/upload/register-document", {
          docType: selType, fileName: file.name, mimeType: file.type,
          fileKey: presign.fileKey, sizeBytes: file.size,
          expiryDate: expiryDate || undefined,
        });
        presignOk = true;
      } catch {
        // R2 not configured — fall back to multipart
      }
      if (!presignOk) {
        const form = new FormData();
        form.append("file", file);
        form.append("docType", selType);
        if (expiryDate) form.append("expiryDate", expiryDate);
        await http.post("/users/me/documents", form, {
          headers: { "Content-Type": "multipart/form-data" },
        });
      }
      setExpiryDate("");
      load();
      return true;
    } catch (err: any) {
      setError(err?.message ?? "Upload failed.");
      return false;
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Remove this document?")) return;
    try {
      await api.del(`/users/me/documents/${id}`);
      setDocs(prev => prev.filter(d => d.id !== id));
    } catch (err: any) {
      setError(err?.message ?? "Delete failed.");
    }
  }

  // Support Coordinator workspace layout — same upload / delete handlers as below.
  if (activeRole === "COORDINATOR") {
    const sorted = [...docs].sort((a, b) => DOC_GROUPS.indexOf(docGroup(a)) - DOC_GROUPS.indexOf(docGroup(b)));
    return (
      <WorkspacePage
        title="Documents"
        description="Professional evidence you have submitted. Participant files stay in their case workspace."
        actions={<PrimaryButton onClick={() => setAddOpen(true)}>Add document</PrimaryButton>}
      >
        {error && <ErrorNote>{error}</ErrorNote>}
        <Panel title="Professional documents" bodyClassName="px-5">
          <p className="m-0 pt-4 text-sm text-[#69707e]">Add professional evidence to your account. Shiftify does not verify documents.</p>
          {loading ? <Empty>Loading…</Empty> : !sorted.length ? <Empty>No documents uploaded yet. Add your insurance and qualifications to get started.</Empty> : (
            <div className="divide-y divide-[#e4e6ed]">
              {sorted.map(doc => {
                const group = docGroup(doc);
                const typeLabel = ALL_LABELS.find(t => t.value === doc.docType)?.label ?? doc.docType;
                const chip = group === "Expired" ? <Chip tone="red">Expired</Chip>
                  : group === "Expiring soon" ? <Chip tone="amber">Expiring soon</Chip>
                  : <Chip tone="green">Submitted</Chip>;
                return (
                  <div key={doc.id} className="flex flex-wrap items-center justify-between gap-3 py-5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-900">{doc.fileName}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {typeLabel} · {doc.expiryDate ? `Expires ${new Date(doc.expiryDate).toLocaleDateString("en-AU")}` : "No expiry recorded"}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      {chip}
                      <OutlineButton onClick={() => setViewDoc(doc)}>View record</OutlineButton>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Panel>
        {addOpen && (
          <DocModal title="Add professional document" onClose={() => { setAddOpen(false); setPickedFile(null); }}>
            <label className="block text-xs text-[#69707e]">Choose document *
              <input ref={fileRef} type="file" accept=".pdf,.jpg,.jpeg,.png" className={`${fieldClass} mt-1.5 w-full py-1.5`} onChange={(e) => setPickedFile(e.target.files?.[0] ?? null)} />
            </label>
            <p className="m-0 text-xs text-[#69707e]">PDF, JPG or PNG. Max 10 MB.</p>
            <label className="block text-xs text-[#69707e]">Document type
              <select value={selType} onChange={e => setSelType(e.target.value)} className={`${fieldClass} mt-1.5 w-full`} aria-label="Document type">
                {docTypes.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </label>
            <label className="block text-xs text-[#69707e]">Expiry date
              <input type="date" value={expiryDate} onChange={e => setExpiryDate(e.target.value)} className={`${fieldClass} mt-1.5 w-full`} />
            </label>
            <div><PrimaryButton disabled={!pickedFile || uploading} onClick={async () => { if (pickedFile && await uploadFile(pickedFile)) { setAddOpen(false); setPickedFile(null); } }}>{uploading ? "Submitting…" : "Submit for review"}</PrimaryButton></div>
          </DocModal>
        )}
        {viewDoc && (
          <DocModal title="Document record" onClose={() => setViewDoc(null)}>
            <dl className="m-0 grid grid-cols-[110px_1fr] gap-y-3 text-sm">
              <dt className="text-[#69707e]">File</dt><dd className="m-0 font-semibold text-slate-900">{viewDoc.fileName}</dd>
              <dt className="text-[#69707e]">Type</dt><dd className="m-0 text-slate-900">{ALL_LABELS.find(t => t.value === viewDoc.docType)?.label ?? viewDoc.docType}</dd>
              <dt className="text-[#69707e]">Status</dt><dd className="m-0 text-slate-900">{STATUS_STYLE[viewDoc.status]?.label ?? viewDoc.status}</dd>
            </dl>
            <p className="m-0 text-xs text-[#69707e]">Shiftify does not verify documents.</p>
            <div><OutlineButton onClick={() => { const id = viewDoc.id; setViewDoc(null); void handleDelete(id); }}>Remove</OutlineButton></div>
          </DocModal>
        )}
      </WorkspacePage>
    );
  }

  return (
    <>
      <PageHeader title="Documents" description="Upload compliance documents required to work on Shiftify." />
      <div style={{ maxWidth: 800, margin: "0 auto", padding: "32px 20px", display: "flex", flexDirection: "column", gap: 24 }}>

        {/* Upload card */}
        <Card>
          <CardHeader><CardTitle>Upload a document</CardTitle></CardHeader>
          <CardContent>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
              <div style={{ flex: 1, minWidth: 200 }}>
                <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "var(--td-dark-text-soft)", marginBottom: 4 }}>Document type</label>
                <select
                  value={selType}
                  onChange={e => setSelType(e.target.value)}
                  style={{ width: "100%", height: 40, padding: "0 10px", border: "1.5px solid var(--td-border)", borderRadius: 8, fontSize: 14, background: "var(--td-white)" }}
                >
                  {docTypes.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </div>
              <div style={{ minWidth: 160 }}>
                <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "var(--td-dark-text-soft)", marginBottom: 4 }}>Expiry date (optional)</label>
                <input
                  type="date"
                  value={expiryDate}
                  onChange={e => setExpiryDate(e.target.value)}
                  style={{ width: "100%", height: 40, padding: "0 10px", border: "1.5px solid var(--td-border)", borderRadius: 8, fontSize: 14, background: "var(--td-white)" }}
                />
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
              >
                {uploading ? "Uploading..." : "Choose file & upload"}
              </Button>
              <input ref={fileRef} type="file" accept=".pdf,.jpg,.jpeg,.png" style={{ display: "none" }} onChange={handleUpload} />
            </div>
            <p style={{ fontSize: 12, color: "var(--td-muted)", marginTop: 8 }}>Accepted: PDF, JPG, PNG. Max 10 MB.</p>
          </CardContent>
        </Card>

        {error && (
          <div style={{ background: "var(--td-pink-soft)", border: "1px solid var(--td-pink-tint)", borderRadius: 10, padding: "10px 14px", fontSize: 13, color: "var(--td-pink-hover)" }}>
            {error}
          </div>
        )}

        {/* Documents list */}
        <Card>
          <CardHeader><CardTitle>My documents ({docs.length})</CardTitle></CardHeader>
          <CardContent>
            {loading ? (
              <p style={{ fontSize: 14, color: "var(--td-muted)" }}>Loading...</p>
            ) : docs.length === 0 ? (
              <div style={{ textAlign: "center", padding: "32px 0" }}>
                <div style={{ fontSize: 40, marginBottom: 12 }}>📄</div>
                <p style={{ fontSize: 14, color: "var(--td-muted-dark)", fontWeight: 600 }}>No documents uploaded yet</p>
                <p style={{ fontSize: 13, color: "var(--td-muted)", marginTop: 4 }}>Upload your compliance documents above.</p>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {[...docs].sort((a, b) => DOC_GROUPS.indexOf(docGroup(a)) - DOC_GROUPS.indexOf(docGroup(b))).map((doc, i, arr) => {
                  const group = docGroup(doc);
                  const showHeading = i === 0 || docGroup(arr[i - 1]) !== group;
                  const s = STATUS_STYLE[doc.status] ?? STATUS_STYLE.PENDING;
                  const typeLabel = ALL_LABELS.find(t => t.value === doc.docType)?.label ?? doc.docType;
                  const expiry = expiryInfo(doc.expiryDate);
                  return (
                    <Fragment key={doc.id}>
                    {showHeading && <div style={{ fontSize: 12, fontWeight: 700, color: "var(--td-muted-dark)", textTransform: "uppercase", letterSpacing: 0.4, marginTop: i === 0 ? 0 : 6 }}>{group}</div>}
                    <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "12px 16px", border: "1.5px solid var(--td-border)", borderRadius: 10 }}>
                      <div style={{ width: 36, height: 36, borderRadius: 8, background: "var(--td-grey)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18, flexShrink: 0 }}>
                        📄
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 700, color: "var(--td-ink-800)", marginBottom: 2 }}>{typeLabel}</div>
                        <div style={{ fontSize: 12, color: "var(--td-muted-dark)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{doc.fileName}</div>
                        <div style={{ fontSize: 11, color: "var(--td-muted)", marginTop: 2 }}>
                          Uploaded {new Date(doc.uploadedAt).toLocaleDateString("en-AU")}
                          {doc.expiryDate && ` · Expires ${new Date(doc.expiryDate).toLocaleDateString("en-AU")}`}
                        </div>
                      </div>
                      <div style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-end", flexShrink: 0 }}>
                        <span style={{ padding: "3px 10px", borderRadius: 20, fontSize: 11, fontWeight: 700, background: s.bg, color: s.color }}>
                          {s.label}
                        </span>
                        {expiry && (
                          <span style={{ padding: "3px 10px", borderRadius: 20, fontSize: 11, fontWeight: 700, background: expiry.bg, color: expiry.color }}>
                            {expiry.label}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDelete(doc.id)}
                        style={{ background: "none", border: "none", cursor: "pointer", color: "var(--td-muted)", fontSize: 16, padding: 4, flexShrink: 0 }}
                        title="Remove"
                      >
                        ✕
                      </button>
                    </div>
                    </Fragment>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Compliance checklist — workers & providers only */}
        {isWorker && <Card>
          <CardHeader><CardTitle>{isProvider ? "Required for Providers" : "Required for support workers"}</CardTitle></CardHeader>
          <CardContent>
            {requiredTypes.map(req => {
              const have = docs.some(d => d.docType === req);
              const label = ALL_LABELS.find(t => t.value === req)?.label ?? req;
              return (
                <div key={req} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderBottom: "1px solid var(--td-grey)" }}>
                  <span style={{ fontSize: 16 }}>{have ? "✅" : "⭕"}</span>
                  <span style={{ fontSize: 13, color: have ? "var(--td-ink-700)" : "var(--td-muted-dark)", fontWeight: have ? 600 : 400 }}>
                    {label}
                  </span>
                </div>
              );
            })}
          </CardContent>
        </Card>}
      </div>
    </>
  );
}
