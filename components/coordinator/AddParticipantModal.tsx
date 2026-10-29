"use client";

import Link from "next/link";
import { useEffect } from "react";
import { X } from "lucide-react";

// "Add or connect a participant" popup, as in the approved Support Coordinator workspace.
export function AddParticipantModal({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const option = "flex flex-1 items-center justify-between gap-4 rounded-lg border border-[#e4e6ed] bg-white px-4 py-3 text-left hover:bg-slate-50";
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 px-4 backdrop-blur-[2px]" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Add or connect a participant" className="w-full max-w-[640px] rounded-xl bg-white shadow-xl" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-[#e4e6ed] px-6 py-4">
          <h2 className="m-0 text-lg font-bold text-slate-900">Add or connect a participant</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-8 w-8 place-items-center rounded-lg border border-[#e4e6ed] text-slate-600 hover:bg-slate-50">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex flex-col gap-3 p-6 sm:flex-row">
          <Link href="/participants/connect" className={option}>
            <span className="text-sm font-bold text-slate-900">Connect existing participant</span>
            <span className="max-w-[150px] text-center text-xs text-slate-600">Send a permission request by email.</span>
          </Link>
          <Link href="/participants/new" className={option}>
            <span className="text-sm font-bold text-slate-900">Add a new participant</span>
            <span className="max-w-[170px] text-center text-xs text-slate-600">Record authority and create a managed case.</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
