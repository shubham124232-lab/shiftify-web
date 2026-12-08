"use client";

// Participant demo "Activity timeline" on a request: what has happened so far, oldest first.
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

interface ActivityEvent { type: string; at: string; name: string | null; category?: string | null }

const LABEL: Record<string, string> = {
  CREATED: "Request created", INVITED: "Invitation sent", RESPONSE_RECEIVED: "Response received", OFFER_SENT: "Offer sent",
  CONFIRMED: "Support confirmed", STARTED: "Support started", COMPLETED: "Completion reported",
  COMPLETION_CONFIRMED: "Completion confirmed", CANCELLED: "Cancelled", CLOSED: "Closed", CONCERN_RAISED: "Concern raised",
};

// Concern events carry only the category: the message body stays in the conversation.
const CONCERN_CATEGORY: Record<string, string> = { WORKER: "Worker", TIMING: "Timing", SAFETY: "Safety", OTHER: "Other" };
function detail(e: ActivityEvent): string {
  if (e.type === "CONCERN_RAISED") return e.category ? ` · ${CONCERN_CATEGORY[e.category] ?? e.category}` : "";
  return e.name ? ` · ${e.name}` : "";
}

export function JobActivity({ jobId }: { jobId: string }) {
  const [events, setEvents] = useState<ActivityEvent[] | null>(null);
  useEffect(() => {
    api.get<{ activity: ActivityEvent[] }>(`/jobs/${jobId}/activity`).then((r) => setEvents(r.activity ?? [])).catch(() => setEvents([]));
  }, [jobId]);
  if (!events?.length) return null;
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
      <div className="border-b border-slate-100 px-6 py-4"><h2 className="m-0 text-base font-semibold text-slate-900">Activity timeline</h2></div>
      <ol className="m-0 list-none space-y-3 px-6 py-4">
        {events.map((e, i) => (
          <li key={`${e.type}-${i}`} className="flex gap-3 text-sm">
            <span className="w-36 shrink-0 text-slate-500">{new Date(e.at).toLocaleString("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
            <span className="text-slate-900">{LABEL[e.type] ?? e.type}{detail(e)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
