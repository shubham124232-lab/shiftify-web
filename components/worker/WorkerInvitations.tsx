"use client";

// Support Worker demo "Invitations": new invitations with Review, and the note that accepting an invitation uses no
// public Connect action. Review opens the request, where "Accept invitation" shows the access disclosure first.
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { TierBadge } from "@/components/provider/timing";
import { JOB_CATEGORIES } from "@/lib/constants/categories";
import { shiftText } from "@/lib/schedule";

interface Invite {
  id: string; status: string; amountAud?: number | string | null;
  job: { id: string; title: string; urgency?: string; category?: string; suburb?: string; scheduledStartAt?: string; totalHours?: number | string | null };
}

export function WorkerInvitations() {
  const [invites, setInvites] = useState<Invite[] | null>(null);
  useEffect(() => {
    api.get<{ invites: Invite[] }>("/job-invites").then((r) => setInvites((r.invites ?? []).filter((i) => i.status === "PENDING"))).catch(() => setInvites([]));
  }, []);
  return (
    <>
      <PageHeader title="Invitations" description="Review shift-specific invitations before sharing your details." />
      <div className="ws-page">
        <section className="pd-panel">
          <div className="pd-panel-head"><h2>New invitations</h2></div>
          {invites === null ? <div className="pd-quiet-empty">Loading…</div> : invites.length === 0 ? (
            <div className="p-5"><p className="pd-info-banner m-0">Invitations will appear when someone approaches you.</p></div>
          ) : (
            <div style={{ padding: "8px 0" }}>{invites.map((i) => (
              <article key={i.id} className="pd-request-row">
                <div>
                  <div className="pd-row-title">{i.job.urgency && <TierBadge urgency={i.job.urgency} />}{i.amountAud != null && <span className="pd-badge">Provider invitation</span>}</div>
                  <strong className="block text-[15px] text-[#17181d]">{i.job.title}</strong>
                  <p className="m-0 text-sm text-[#555a68]">{[JOB_CATEGORIES.find((c) => c.value === i.job.category)?.label, i.job.suburb, i.job.totalHours ? `${Number(i.job.totalHours)} hours` : null, i.job.scheduledStartAt ? shiftText(i.job.scheduledStartAt, new Date(i.job.scheduledStartAt).toLocaleString("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })) : null].filter(Boolean).join(" · ")}</p>
                </div>
                <div className="pd-row-end"><Link href={`/jobs/${i.job.id}?invite=${i.id}`} className="pd-btn pd-btn-sm pd-btn-primary">Review</Link></div>
              </article>
            ))}</div>
          )}
        </section>
        <p className="pd-info-banner">Receiving and accepting an invitation does not deduct a public Connect action. Direct Connect is included in paid Provider plans. An accepted connection is not a confirmed shift.</p>
      </div>
    </>
  );
}
