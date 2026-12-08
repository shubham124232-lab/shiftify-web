"use client";

// The poster's three ways out when cancelling: offer it to someone else from the
// responses, repost it as a new request, or cancel completely.
import { api } from "@/lib/api";

export type CancelMode = "OTHER" | "REPOST" | "CANCEL";

/** Responses still in play other than the person being released. */
export function otherResponders(apps: { status: string; applicantUserId: string }[], releasedId?: string | null) {
  return apps.filter((a) => a.applicantUserId !== releasedId && !["WITHDRAWN", "DECLINED"].includes(a.status)).length;
}

export function CancelChoices({ mode, onChange, canChooseOther, others }: { mode: CancelMode; onChange: (m: CancelMode) => void; canChooseOther: boolean; others: number }) {
  const opts: { key: CancelMode; title: string; body: string; disabled?: boolean }[] = [
    ...(canChooseOther ? [{
      key: "OTHER" as const, title: "Choose someone else from the responses",
      body: others > 0 ? `Cancel this person and reopen the request. ${others} other response${others === 1 ? "" : "s"} stay${others === 1 ? "s" : ""} for you to offer it to.` : "No other responses yet. The request reopens and waits for new responses.",
    }] : []),
    { key: "REPOST", title: "Repost as a new request", body: "Cancel this request and open a copy as a draft. Review the dates and address, then post it." },
    { key: "CANCEL", title: "Cancel completely", body: "The request closes and its history stays available." },
  ];
  return (
    <div className="mt-3 space-y-2" role="radiogroup" aria-label="How do you want to cancel?">
      {opts.map((o) => (
        <label key={o.key} className={`flex cursor-pointer gap-3 rounded-lg border px-3 py-2.5 text-sm ${mode === o.key ? "border-[#c91355] bg-[#fff0f5]" : "border-[#e4e6ed]"}`}>
          <input type="radio" name="cancel-mode" className="mt-1" checked={mode === o.key} onChange={() => onChange(o.key)} />
          <span><strong className="block text-[#17181d]">{o.title}</strong><span className="text-[#555a68]">{o.body}</span></span>
        </label>
      ))}
    </div>
  );
}

/** Runs the chosen option. Returns the new draft id for a repost. */
export async function runCancel(mode: CancelMode, jobId: string, reason: string): Promise<string | null> {
  const body = { reasonCategory: "OTHER", reason: reason.trim().slice(0, 500) || undefined };
  if (mode === "OTHER") { await api.patch(`/jobs/${jobId}/release-reopen`, body); return null; }
  if (mode === "REPOST") {
    // Copy first, so a failed copy never leaves the request cancelled with nothing to post.
    const res = await api.post<{ job: { id: string } }>(`/jobs/${jobId}/duplicate`, {});
    await api.patch(`/jobs/${jobId}/cancel`, body);
    return res.job.id;
  }
  await api.patch(`/jobs/${jobId}/cancel`, body);
  return null;
}
