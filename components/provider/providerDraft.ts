// Provider "Save draft" for the Branch, Administrator invitation and Service line popups.
// The half-filled form is kept on the server per organisation, so it survives a reload or another device.
import { api } from "@/lib/api";

export type DraftKind = "BRANCH" | "ADMINISTRATOR" | "SERVICE_LINE";

export async function loadDraft<T>(kind: DraftKind, refId = "new"): Promise<T | null> {
  try {
    const r = await api.get<{ draft: { data: T } | null }>(`/provider-drafts/${kind}?refId=${encodeURIComponent(refId)}`);
    return r.draft?.data ?? null;
  } catch { return null; }
}

export async function saveDraft(kind: DraftKind, data: object, refId = "new"): Promise<void> {
  await api.put(`/provider-drafts/${kind}`, { refId, data });
}

export async function clearDraft(kind: DraftKind, refId = "new"): Promise<void> {
  try { await api.delete(`/provider-drafts/${kind}?refId=${encodeURIComponent(refId)}`); } catch { /* nothing to clear */ }
}
