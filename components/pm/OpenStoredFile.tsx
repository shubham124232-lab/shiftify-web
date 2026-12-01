"use client";

import { useState } from "react";
import { api } from "@/lib/api";

/** "Open file" on a Plan Manager file record. Records saved before storage was connected only have the name. */
export function OpenStoredFile({ endpoint }: { endpoint: string }) {
  const [note, setNote] = useState<string | null>(null);
  async function open() {
    setNote(null);
    // The tab is opened before the request so the browser does not block it as a popup.
    const tab = window.open("", "_blank");
    if (tab) tab.opener = null;
    try {
      const { url } = await api.get<{ url: string }>(endpoint);
      if (tab) tab.location.href = url;
      else window.location.assign(url);
    } catch (e) {
      tab?.close();
      setNote(e instanceof Error ? e.message : "Could not open the file");
    }
  }
  return (
    <div className="my-3">
      <button type="button" className="pd-btn pd-btn-sm" onClick={open}>Open file</button>
      {note && <p className="pd-info-banner mt-2">{note}</p>}
    </div>
  );
}
