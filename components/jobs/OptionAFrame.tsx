"use client";

// Option A booking-flow frame (client PDF "Option A · booking flow"), shared by every role's request page:
// header card with status chips and the Posted → Completed strip, the dark When/Where card, small info cards,
// and the responder's "You've received an offer" card. Presentation only: each page keeps its own data and actions.
import type { ReactNode } from "react";
import { shiftText } from "@/lib/schedule";
import { timeLeftLabel } from "@/components/booking/offer-window";

export const OPTION_A_STEPS = ["Posted", "Responses", "Offer sent", "Accepted", "Shift day", "Completed"];

// Where the booking is on the strip: 1 responses, 2 offer sent, 4 shift day (accepted), 6 all done. null hides the strip.
export function optionAStage(job: { status: string; workerConfirmedAt?: string | null }, offerPending = false): number | null {
  if (job.status === "CANCELLED" || job.status === "DRAFT") return null;
  if (["COMPLETED", "CONFIRMED"].includes(job.status)) return 6;
  if (job.workerConfirmedAt && ["ASSIGNED", "IN_PROGRESS"].includes(job.status)) return 4;
  if (offerPending || job.status === "OFFERED") return 2;
  return 1;
}

interface WhenJob { scheduledStartAt: string; scheduledEndAt: string | null }
export function optionAWhen(job: WhenJob) {
  const start = new Date(job.scheduledStartAt);
  const end = job.scheduledEndAt ? new Date(job.scheduledEndAt) : null;
  const day = shiftText(job.scheduledStartAt, start.toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short" }));
  const time = (d: Date) => shiftText(job.scheduledStartAt, d.toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" }));
  const hours = end ? Math.round(((end.getTime() - start.getTime()) / 3600000) * 10) / 10 : null;
  return { day, range: end ? `${time(start)} – ${time(end)}` : time(start), hours };
}

// Suburb and postcode show from the first open; the exact address only arrives from the API once the booking is confirmed.
export function placeLine(job: { suburb: string; state: string; postcode?: string | null }) {
  return `${job.suburb}${job.postcode ? ` ${job.postcode}` : ""}, ${job.state}`;
}

export function OACard({ children, className = "", id }: { children: ReactNode; className?: string; id?: string }) {
  return <section id={id} className={`rounded-2xl border border-[#e4e6ed] bg-white p-5 ${className}`}>{children}</section>;
}

export function OAHeader({ chips, title, byline, status, stage, responses }: {
  chips: ReactNode; title: string; byline: ReactNode; status?: ReactNode; stage: number | null; responses?: number | null;
}) {
  return (
    <OACard>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center gap-2">{chips}</div>
          <h1 className="m-0 text-3xl font-extrabold text-[#17181d]">{title}</h1>
          <p className="m-0 mt-2 text-sm text-slate-500">{byline}</p>
        </div>
        {status}
      </div>
      {stage !== null && (
        <ol className="mt-6 grid grid-cols-3 gap-3 p-0 text-sm sm:grid-cols-6">
          {OPTION_A_STEPS.map((s, i) => (
            <li key={s} className={`list-none border-t-4 pt-2 ${i < stage ? "border-[#17805f] text-[#17805f]" : i === stage ? "border-[#c91355] font-semibold text-[#c91355]" : "border-[#e4e6ed] text-slate-400"}`}>
              {i < stage ? "✓ " : ""}{s === "Responses" && responses != null ? `Responses (${responses})` : s}
            </li>
          ))}
        </ol>
      )}
    </OACard>
  );
}

export function OAStatusChip({ tone, children }: { tone: "green" | "rose" | "amber" | "grey"; children: ReactNode }) {
  const cls = tone === "green" ? "bg-[#e3f5f0] text-[#17805f]" : tone === "rose" ? "bg-[#fbe6ee] text-[#c91355]" : tone === "amber" ? "bg-[#fff3e0] text-[#b45309]" : "bg-slate-100 text-slate-600";
  return <span className={`rounded-full px-4 py-2 text-sm font-semibold ${cls}`}>● {children}</span>;
}

export function OAChip({ tone = "blue", children }: { tone?: "blue" | "amber"; children: ReactNode }) {
  return <span className={`rounded-full px-3 py-1 text-xs font-semibold ${tone === "amber" ? "bg-[#fff4e0] text-[#8a5a00]" : "bg-[#e7ebf7] text-[#3d4f8a]"}`}>{children}</span>;
}

export function OAWhenWhere({ job, where, children }: { job: WhenJob; where: string; children?: ReactNode }) {
  const when = optionAWhen(job);
  return (
    <section className="rounded-2xl bg-[#17181d] p-5 text-white">
      <p className="m-0 text-xs uppercase tracking-wider text-slate-300">When</p>
      <p className="m-0 mt-1 text-3xl font-extrabold">{when.day}</p>
      <p className="m-0 mt-1 text-base">{when.range}{when.hours != null ? ` · ${when.hours} hours` : ""}</p>
      <p className="m-0 mt-4 text-xs uppercase tracking-wider text-slate-300">Where</p>
      <p className="m-0 mt-1 text-sm">{where}</p>
      {children}
    </section>
  );
}

export function OAInfo({ title, children }: { title: string; children: ReactNode }) {
  return <OACard><h2 className="m-0 text-base font-bold">{title}</h2><div className="mt-2 text-sm text-slate-600">{children}</div></OACard>;
}

export const TIME_TO_ACCEPT = "Last Minute 5 min · Urgent 15 min · Short Notice 30 min · Routine 2 h. Offers close 30 min before the shift starts.";

// Responder view, step 3 of the PDF: what a worker or Provider sees when an offer arrives.
export function OAOfferCard({ title, from, respondBy, live, facts, actions, note }: {
  title: string; from: string; respondBy?: string | null; live: boolean;
  facts: { label: string; value: ReactNode; sub?: ReactNode }[]; actions: ReactNode; note: ReactNode;
}) {
  const minsLeft = respondBy ? Math.max(0, Math.round((new Date(respondBy).getTime() - Date.now()) / 60000)) : null;
  return (
    <section className="rounded-2xl border-2 border-[#c91355] bg-white p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="m-0 text-xs font-bold uppercase tracking-wider text-[#c91355]">You&apos;ve received an offer</p>
          <h2 className="m-0 mt-2 text-2xl font-extrabold text-[#17181d]">{title}</h2>
          <p className="m-0 mt-1 text-sm text-slate-500">{from}</p>
        </div>
        {respondBy && (
          <div className="rounded-xl bg-[#fbe6ee] px-4 py-3 text-right">
            <p className="m-0 text-xs uppercase tracking-wider text-slate-500">Respond by</p>
            <p className="m-0 text-2xl font-extrabold text-[#17181d]">{shiftText(respondBy, new Date(respondBy).toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" }))}</p>
            {live && minsLeft !== null && <p className="m-0 text-sm font-semibold text-[#c91355]">{timeLeftLabel(minsLeft)}</p>}
          </div>
        )}
      </div>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {facts.map((f) => (
          <div key={f.label} className="rounded-xl bg-[#f4f5f8] p-4">
            <p className="m-0 text-xs uppercase text-slate-500">{f.label}</p>
            <div className="mt-1 font-semibold">{f.value}</div>
            {f.sub && <p className="m-0 text-sm text-slate-500">{f.sub}</p>}
          </div>
        ))}
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-3">{live ? actions : <span className="rounded-full bg-[#fbe6ee] px-4 py-2 text-sm font-semibold text-[#c91355]">Offer expired</span>}</div>
      <p className="m-0 mt-3 text-sm text-slate-600">{note}</p>
    </section>
  );
}

export function OAProviderNote() {
  return (
    <section className="rounded-2xl bg-[#17181d] p-5 text-white">
      <p className="m-0 text-xs font-bold uppercase tracking-wider text-slate-300">Accepting as a provider?</p>
      <p className="m-0 mt-2 text-sm">It&apos;s the same single button. Your organisation accepts, and you choose which team member attends after the booking is confirmed.</p>
    </section>
  );
}
