"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

/**
 * Guarded 10-second Undo (client demos, 18 Nov 2026). Shown after sending or accepting an offer. The server refuses
 * the undo once 10 seconds have passed or another action has changed the record.
 */
export function UndoBar({ message, endpoint, body = {}, onDone, onUndone }: {
  message: string;
  endpoint: string;
  body?: Record<string, unknown>;
  onDone: () => void;
  onUndone: () => void;
}) {
  const [left, setLeft] = useState(10);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (left <= 0) { onDone(); return; }
    const t = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [left]); // eslint-disable-line react-hooks/exhaustive-deps

  async function undo() {
    setBusy(true); setError(null);
    try { await api.patch(endpoint, body); onUndone(); }
    catch (e) { setError(e instanceof Error ? e.message : "Undo is no longer available."); setBusy(false); }
  }

  return (
    <div role="status" aria-live="polite" className="flex flex-wrap items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[15px] text-emerald-900">
      <span className="font-semibold">{message}</span>
      {left > 0 && !error && (
        <button type="button" disabled={busy} onClick={undo}
          className="min-h-[44px] rounded-lg border border-emerald-400 bg-white px-4 text-[15px] font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50">
          {busy ? "Undoing…" : `Undo (${left}s)`}
        </button>
      )}
      {error && <span className="text-sm text-red-700">{error}</span>}
    </div>
  );
}
