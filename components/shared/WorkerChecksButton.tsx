"use client";

// Demo "Worker checks" popup. Shiftify does not verify documents, so this only says whether the required documents
// have been submitted: no check results, no file list and no files.
import { useState } from "react";
import { PmModal } from "@/components/pm/pm-shared";

export function WorkerChecksButton({ name, documents, label = "Worker checks", className = "pd-btn pd-btn-sm" }: { name: string; documents: string; label?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>{label}</button>
      {open && (
        <PmModal title={`Worker checks — ${name}`} onClose={() => setOpen(false)} footer={<button type="button" className="pd-btn" onClick={() => setOpen(false)}>Close</button>}>
          <p className="m-0 text-sm font-semibold text-[#17181d]">{documents || "Document status not available"}</p>
          <p className="pd-info-banner my-3">Shiftify does not verify documents. Submitted documents do not establish suitability for any engagement. Confirm checks, expiry and suitability directly.</p>
        </PmModal>
      )}
    </>
  );
}
