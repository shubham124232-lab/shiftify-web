"use client";

// SC-D04 "Confirmed Support" — agreed support arrangements, from confirmation through to completion.

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import {
  WorkspacePage, Panel, Chip, Empty, ErrorNote, OutlineButton,
  useCoordinatorParticipants, useParticipantScope, when, shortName,
} from "@/components/coordinator/workspace-ui";

interface Job {
  id: string; title: string; suburb: string; state: string; scheduledStartAt: string; scheduledEndAt?: string | null;
  status: string; participantName?: string | null; deliveredByName?: string | null; forParticipantUserId?: string | null;
}

const CHIP: Record<string, { chip: string; tone: "green" | "blue" | "slate" }> = {
  ASSIGNED:    { chip: "Confirmed",   tone: "green" },
  IN_PROGRESS: { chip: "In progress", tone: "blue" },
  COMPLETED:   { chip: "Completed",   tone: "slate" },
  CONFIRMED:   { chip: "Completed",   tone: "slate" },
};

export function CoordinatorConfirmedSupport() {
  const participants = useCoordinatorParticipants();
  const [participant, setParticipant] = useParticipantScope();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.get<{ jobs: Job[] }>("/jobs/my")
      .then((r) => setJobs(r.jobs ?? []))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const shown = jobs
    .filter((j) => participant === "ALL" || j.forParticipantUserId === participant)
    .filter((j) => !!CHIP[j.status]);

  return (
    <WorkspacePage
      title="Confirmed Support"
      description="Agreed support, cancellations and continuity of care."
      participantView={{ value: participant, onChange: setParticipant, participants }}
      actions={<OutlineButton href="/calendar">Weekly calendar</OutlineButton>}
    >
      {error && <ErrorNote>{error}</ErrorNote>}
      <Panel title="Support arrangements" bodyClassName="px-5">
        {loading ? <Empty>Loading…</Empty> : !shown.length ? <Empty>No support arrangements yet.</Empty> : (
          <div className="divide-y divide-[#e4e6ed]">
            {shown.map((j) => (
              <div key={j.id} className="flex flex-wrap items-center justify-between gap-4 py-5">
                <div className="min-w-0">
                  <Chip tone={CHIP[j.status].tone}>{CHIP[j.status].chip}</Chip>
                  <p className="mt-2 truncate text-sm font-bold text-[#17181d]">{j.title}</p>
                  <p className="mt-1 text-xs text-slate-500">{[j.participantName && shortName(j.participantName), j.deliveredByName, j.suburb].filter(Boolean).join(" · ")}</p>
                  <p className="mt-1 text-xs text-slate-500">{when(j.scheduledStartAt)}{j.scheduledEndAt ? ` — ${when(j.scheduledEndAt)}` : ""}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <OutlineButton href={`/jobs/${j.id}`}>View support</OutlineButton>
                  <OutlineButton href={`/jobs/${j.id}#messages`}>Message</OutlineButton>
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </WorkspacePage>
  );
}
