"use client";

// Demo "Call permission" popup: shown only when the server released the poster's number after their consent.
import { X } from "lucide-react";
import { Portal } from "@/components/ui/portal";

export function CallPermissionDialog({ phone, onClose }: { phone: string; onClose: () => void }) {
  return (
    <Portal>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label="Call permission">
        <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="m-0 text-lg font-extrabold text-[#17181d]">Call permission</h2>
            <button type="button" aria-label="Close" onClick={onClose} className="rounded p-1 text-[#69707e]"><X size={18} /></button>
          </div>
          <p className="pd-info-banner">The initiator has allowed phone sharing after consent.</p>
          <p className="my-3 text-xl font-bold text-[#17181d]">{phone}</p>
          <div className="pd-buttons">
            <a href={`tel:${phone.replace(/\s/g, "")}`} className="pd-btn pd-btn-primary">Call</a>
            <button type="button" className="pd-btn" onClick={onClose}>Close</button>
          </div>
        </div>
      </div>
    </Portal>
  );
}
