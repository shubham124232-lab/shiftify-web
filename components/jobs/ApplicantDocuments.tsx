"use client";

// The account that posted a request opens an applicant's uploaded documents here. Shiftify does not verify
// documents; the server sends the disclaimer and only allows access while the application is active.

import { useRef, useState } from "react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";

interface ApplicantDoc {
  id: string;
  docType: string;
  title: string | null;
  fileName: string;
  issuer: string | null;
  referenceNumber: string | null;
  expiryDate: string | null;
  uploadedAt: string;
}

const day = (iso: string) => new Date(iso).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" });
const typeName = (v: string) => v.replace(/_/g, " ").toLowerCase().replace(/\b(ndis|wwcc|cpr|abn)\b/g, (w) => w.toUpperCase()).replace(/^./, (c) => c.toUpperCase());

/** True while the application is pending or offered (the server makes the final decision). */
export const canOpenApplicantDocuments = (applicationStatus: string) => ["INTERESTED", "SHORTLISTED", "SELECTED"].includes(applicationStatus);

export function ApplicantDocuments({ jobId, applicationId, count }: { jobId: string; applicationId: string; count?: number }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<{ disclaimer: string; documents: ApplicantDoc[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const openingRef = useRef(false);
  const base = `/jobs/${jobId}/applications/${applicationId}/documents`;

  async function toggle() {
    if (open) { setOpen(false); return; }
    setOpen(true); setError(null); setData(null);
    try {
      setData(await api.get<{ disclaimer: string; documents: ApplicantDoc[] }>(base));
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load the documents."); }
  }

  async function openFile(documentId: string) {
    if (openingRef.current) return; // synchronous guard: a fast double-click must not open two tabs
    openingRef.current = true;
    setOpening(documentId);
    setError(null);
    // The tab is opened before the request so the browser does not block it as a popup.
    const tab = window.open("", "_blank");
    if (tab) tab.opener = null;
    try {
      const { viewUrl } = await api.get<{ viewUrl: string }>(`${base}/${documentId}/view`);
      if (tab) tab.location.href = viewUrl;
      else window.location.assign(viewUrl);
    } catch (e) {
      tab?.close();
      setError(e instanceof Error ? e.message : "Could not open the document.");
    } finally {
      openingRef.current = false;
      setOpening(null);
    }
  }

  if (count === 0) return <p className="m-0 mt-1 text-xs text-slate-500">No documents submitted.</p>;

  return (
    <div className="mt-2 text-xs">
      <Button size="sm" variant="outline" className="h-7 px-2.5 text-xs" onClick={() => void toggle()} aria-expanded={open}>
        {open ? "Hide documents" : count === undefined ? "View documents" : `View documents (${count})`}
      </Button>
      {open && (
        <div className="mt-2 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
          {error && <p className="m-0 text-red-600">{error}</p>}
          {!data && !error && <p className="m-0 text-slate-500">Loading…</p>}
          {data && (
            <>
              <p className="m-0 rounded-md border border-amber-200 bg-amber-50 p-2 font-semibold text-amber-900">{data.disclaimer}</p>
              {data.documents.length === 0 && <p className="m-0 text-slate-500">No documents submitted.</p>}
              <ul className="m-0 list-none space-y-1.5 p-0">
                {data.documents.map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-3 py-2">
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-slate-900">{d.title || typeName(d.docType)}</span>
                      <span className="block break-words text-slate-500">
                        {[
                          d.fileName,
                          d.issuer,
                          d.referenceNumber,
                          `Uploaded ${day(d.uploadedAt)}`,
                          d.expiryDate ? `Expiry date (entered by applicant): ${day(d.expiryDate)}` : "No expiry date entered",
                        ].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <Button size="sm" variant="outline" disabled={opening !== null} aria-busy={opening === d.id} onClick={() => void openFile(d.id)}>{opening === d.id ? "Opening…" : "Open"}</Button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </div>
  );
}
