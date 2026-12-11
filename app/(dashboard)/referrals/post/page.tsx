"use client";

// Plan Manager "Post Referral Request" (Plan Manager demo): four steps, What, When, Where, Review, each made of the
// demo's sections. Public details are kept apart from private case information: private notes go only to the
// Plan Manager's internal note, never to the public referral.
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { TierBadge } from "@/components/provider/timing";
import { TermHelp } from "@/components/shared/TermHelp";
import { QuickSchedule } from "@/components/shared/QuickSchedule";
import { stateFromPostcode } from "@/lib/au-postcode";
import { Notice, type CaseDetails, type PmCaseRow } from "@/components/pm/pm-shared";
import { isScheduleTbc, SCHEDULE_TBC_LABEL, shiftText } from "@/lib/schedule";

const SERVICES: Record<string, { category: string; tasks: string[] }> = {
  "Personal care": { category: "PERSONAL_CARE", tasks: ["Morning routine", "Showering / dressing", "Transfers", "Other personal care"] },
  "Community access": { category: "COMMUNITY_ACCESS", tasks: ["Community participation", "Shopping / activities", "Appointment accompaniment", "Other community access"] },
  "Daily living": { category: "DOMESTIC_ASSISTANCE", tasks: ["Cleaning", "Laundry", "Meal preparation", "Routine support", "Other daily living"] },
  "Transport": { category: "TRANSPORT", tasks: ["Appointments", "Community transport", "Wheelchair-accessible transport", "Other transport"] },
  "Overnight support": { category: "OVERNIGHT_SUPPORT", tasks: ["Active overnight", "Sleepover", "Drop-in visits", "Other overnight"] },
  "Respite": { category: "RESPITE", tasks: ["In-home respite", "Day respite", "Short stay with support", "Other respite"] },
  "Psychosocial support": { category: "OTHER", tasks: ["Routine and confidence", "Community participation", "Continuity of support", "Other psychosocial support"] },
  "Complex care": { category: "HIGH_INTENSITY", tasks: ["Participant-specific training", "High-intensity support", "Clinical provider enquiry", "Other specialist support"] },
  "Behaviour support assistance": { category: "BEHAVIOUR_SUPPORT", tasks: ["Plan implementation", "Specialist capability", "Other behaviour support"] },
  "Housing and SIL or SDA": { category: "SIL_SUPPORT", tasks: ["SIL support provider", "SDA housing options", "Housing and support connection", "Other housing enquiry"] },
  "Other disability support": { category: "OTHER", tasks: ["Other service requirement"] },
};
const PURPOSES = ["New provider connection", "Ongoing service gap", "Urgent temporary gap", "Provider replacement / transfer", "Provider discovery / comparison", "Housing / SIL / SDA connection", "Coordinator requested sourcing", "Administrative-ready provider", "Other"];
const DELIVERY = ["Participant home", "Community-based", "Provider premises", "Online / virtual", "Hybrid", "Transport support", "Housing / accommodation"];
const RADIUS = ["5 km", "10 km", "25 km", "50 km", "Statewide", "Regional options welcome"];
const SEEKING = ["Provider only", "Registered provider", "Provider or worker", "Worker only", "Housing / SIL / SDA provider"];
const CAPABILITIES = ["Insurance", "ABN", "Plan-managed invoicing", "Worker screening", "Working with Children Check", "Personal care capability", "Accessible transport", "Specialist training", "Service agreement capability"];
const CONTINUITY = ["Small consistent team", "Same professional preferred", "Provider roster acceptable", "Backup capacity needed"];
const FUNDING: [string, string][] = [["PLAN_MANAGED", "Plan-managed"], ["MIXED", "Mixed — confirm plan-managed component"]];
const INVOICE = ["Invoice directly to plan manager", "Confirm billing route with provider", "Participant handles service details; provider invoices plan manager"];
const AGREEMENT = ["Required before service starts", "Discuss after shortlist", "Not required for discovery only"];
const RATE = ["Quote first", "Discuss directly", "Review proposed hourly rate", "Review session or package quote"];
// "Preferred network only" invites the active saved network on publish; both invite-only options stay off the boards.
const VISIBILITY: { label: string; value: string }[] = [
  { label: "Eligible providers", value: "PROVIDERS_ONLY" }, { label: "Providers and workers", value: "ALL" },
  { label: "Preferred network only", value: "PREFERRED_NETWORK" }, { label: "Invited professionals only", value: "INVITED_ONLY" }, { label: "Workers only", value: "WORKERS_ONLY" },
];
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const STEPS = ["What", "When", "Where", "Review"];
const TIMING = [SCHEDULE_TBC_LABEL, "Scheduled support"];

function band(iso: string) {
  const h = (new Date(iso).getTime() - Date.now()) / 3_600_000;
  return h <= 2 ? "LAST_MINUTE" : h <= 6 ? "URGENT" : h <= 48 ? "SHORT_NOTICE" : "ROUTINE";
}
// Edit / Continue draft: the private note is written as "Label: value" lines (see payload), so it can be read back.
const NOTE_KEYS: [string, string][] = [
  ["Private case reference", "caseReference"], ["Transition / current provider", "currentProvider"], ["Private context", "context"],
  ["Authorised support contact", "supportContact"], ["Private meeting / access details", "privateLocation"], ["Invoice route", "invoiceRoute"],
  ["Service agreement", "agreement"], ["Rate arrangement", "rateArrangement"], ["Private administrative note", "privateAdmin"],
];
function readNote(note: string | null | undefined) {
  const out: Record<string, string> = {};
  let key: string | null = null;
  for (const line of (note ?? "").split("\n")) {
    const hit = NOTE_KEYS.find(([label]) => line.startsWith(`${label}: `));
    if (hit) { key = hit[1]; out[key] = line.slice(hit[0].length + 2); }
    else if (key) out[key] += `\n${line}`;
  }
  return out;
}
const localInput = (iso: string | null | undefined) => (iso && !isScheduleTbc(iso) ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "");
interface EditJob {
  id: string; status: string; title: string; description: string; suburb: string; state: string; postcode: string | null; fundingType: string | null;
  scheduledStartAt: string; scheduledEndAt: string; applicationDeadlineAt: string | null; isRecurring: boolean; visibilityTarget: string | null;
  recurrencePattern: { days?: string[]; endDate?: string | null } | null; selectedTasks: string[] | null; workerPreferences: Record<string, unknown> | null;
  internalNote: string | null; forParticipantUserId: string; contactPreferences?: { sharePhone?: boolean } | null;
}

interface CaseAuthority { authorisingRole: string | null; authorisingPerson: string | null }
const authorityText = (c: CaseAuthority) => [c.authorisingRole || "Participant", c.authorisingPerson].filter(Boolean).join(" · ");

const fmt = (v: string) => shiftText(v, (v ? new Date(v).toLocaleString("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "—"));

/** Demo "Add more details": the optional fields of a step, closed until asked for (open when one is already filled). */
function MoreDetails({ filled, children }: { filled: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(filled);
  return (
    <details className="mb-3 rounded-lg border border-[#e4e6ed] px-3 py-2" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="cursor-pointer text-sm font-semibold text-[#17181d]">Add more details</summary>
      <div className="mt-3">{children}</div>
    </details>
  );
}

// Defined outside the page so its fields keep focus while typing.
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="mb-6 border-b border-[#eef0f4] pb-5 last:border-0"><h3 className="m-0 mb-3 text-[15px] font-bold text-[#17181d]">{title}</h3>{children}</section>;
}

export default function PostReferralPage() {
  const router = useRouter();
  const [cases, setCases] = useState<PmCaseRow[] | null>(null);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [ageGroup, setAgeGroup] = useState<string>("");
  const [authority, setAuthority] = useState("");
  const [f, setF] = useState({
    participantUserId: "", caseReference: "", authorityConfirmed: false,
    title: "", purpose: PURPOSES[0], service: "Personal care", tasks: [] as string[], otherTask: "", description: "", currentProvider: "",
    publicSummary: "", context: "", supportContact: "", preferences: "", contextReviewed: false,
    seeking: "Provider or worker", capabilities: [] as string[], language: "", continuity: CONTINUITY[0],
    funding: "PLAN_MANAGED", invoiceRoute: INVOICE[0], agreement: AGREEMENT[0], rateArrangement: RATE[0], privateAdmin: "", adminReviewed: false,
    timing: TIMING[0], start: "", end: "", deadline: "", recurrence: "One-time", days: [] as string[], repeatUntil: "",
    suburb: "", postcode: "", state: "NSW", delivery: DELIVERY[0], privateLocation: "", transport: "", radius: "25 km",
    visibility: "Providers and workers", identity: "Initials only",
    sharePhone: false, accurate: false, shareConsent: false,
  });
  const set = (p: Partial<typeof f>) => { setF((x) => ({ ...x, ...p })); setMsg(null); };
  // Plan Manager demo "Edit" and "Continue draft": /referrals/post?edit=<referral id> reopens the saved referral.
  const [edit, setEdit] = useState<{ id: string; live: boolean } | null>(null);

  useEffect(() => {
    api.get<{ cases: PmCaseRow[] }>("/pm/cases").then((r) => {
      setCases(r.cases ?? []);
      const q = new URLSearchParams(window.location.search);
      const editId = q.get("edit");
      if (editId) void loadForEdit(editId);
      else if (q.get("participant")) void choose(q.get("participant")!, r.cases ?? []);
    }).catch(() => setCases([]));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function loadForEdit(id: string) {
    try {
      const { job } = await api.get<{ job: EditJob }>(`/jobs/${id}`);
      const wp = job.workerPreferences ?? {};
      const str = (k: string, d = "") => (typeof wp[k] === "string" ? (wp[k] as string) : d);
      const note = readNote(job.internalNote);
      api.get<{ case: CaseAuthority }>(`/pm/cases/${job.forParticipantUserId}`).then((d) => setAuthority(authorityText(d.case))).catch(() => undefined);
      const [description, publicSummary = ""] = job.description === "Draft referral" ? ["", ""] : job.description.split("\n\nCapability summary: ");
      const service = str("service") in SERVICES ? str("service") : "Personal care";
      const tasks: string[] = []; let otherTask = "";
      for (const t of job.selectedTasks ?? []) {
        const i = t.startsWith("Other") ? t.indexOf(": ") : -1;
        if (i > 0) { tasks.push(t.slice(0, i)); otherTask = t.slice(i + 2); } else tasks.push(t);
      }
      setEdit({ id: job.id, live: job.status === "OPEN" });
      setAgeGroup(wp.ageGroup === "CHILD" ? "Child / young person" : "");
      setF((x) => ({
        ...x, participantUserId: job.forParticipantUserId, title: job.title, purpose: str("supportType", PURPOSES[0]), service, tasks, otherTask, description, publicSummary,
        caseReference: note.caseReference ?? "", currentProvider: note.currentProvider ?? "", context: note.context ?? "", supportContact: note.supportContact ?? "",
        privateLocation: note.privateLocation ?? "", invoiceRoute: note.invoiceRoute ?? INVOICE[0], agreement: note.agreement ?? AGREEMENT[0],
        rateArrangement: note.rateArrangement ?? RATE[0], privateAdmin: note.privateAdmin ?? "", preferences: str("preferences"),
        seeking: str("seeking", x.seeking), capabilities: Array.isArray(wp.capabilities) ? (wp.capabilities as string[]) : [], language: str("language"),
        continuity: str("continuity", x.continuity), delivery: str("deliverySetting", x.delivery), radius: str("searchRadius", x.radius), transport: str("transport"),
        identity: str("participantDisplay", x.identity), recurrence: str("repeat", job.isRecurring ? "Weekly" : "One-time"),
        funding: job.fundingType === "MIXED" ? "MIXED" : "PLAN_MANAGED", timing: isScheduleTbc(job.scheduledStartAt) ? TIMING[0] : TIMING[1], start: localInput(job.scheduledStartAt), end: localInput(job.scheduledEndAt),
        deadline: localInput(job.applicationDeadlineAt), days: job.recurrencePattern?.days ?? [], repeatUntil: job.recurrencePattern?.endDate?.slice(0, 10) ?? "",
        suburb: job.suburb, postcode: job.postcode ?? "", state: job.state || x.state, sharePhone: job.contactPreferences?.sharePhone === true,
        visibility: VISIBILITY.find((v) => v.value === (str("reach") || job.visibilityTarget?.replace(/^PAUSED:/, "")))?.label ?? x.visibility,
      }));
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not open this referral" }); }
  }

  const eligible = useMemo(() => (cases ?? []).filter((c) => c.permissionStatus === "APPROVED" && c.approvedPermissions.includes("SOURCE") && !c.archived), [cases]);
  const chosen = eligible.find((c) => c.participant.id === f.participantUserId);

  // Choosing a participant prefills suburb, postcode, funding, preferences and context from the case.
  async function choose(id: string, list = cases ?? []) {
    const c = list.find((x) => x.participant.id === id);
    set({ participantUserId: id, authorityConfirmed: false, contextReviewed: false, accurate: false, shareConsent: false, ...(c?.participant.suburb ? { suburb: c.participant.suburb } : {}) });
    setAgeGroup("");
    setAuthority("");
    if (!id) return;
    try {
      const d = await api.get<{ case: CaseAuthority & { fundingRoute: string | null; details?: CaseDetails | null } }>(`/pm/cases/${id}`);
      setAuthority(authorityText(d.case));
      const det = d.case.details ?? {};
      setAgeGroup(det.ageGroup ?? "");
      setF((x) => ({
        ...x,
        postcode: det.postcode || x.postcode,
        funding: d.case.fundingRoute?.toLowerCase().startsWith("mixed") ? "MIXED" : "PLAN_MANAGED",
        preferences: det.preferences || x.preferences,
        context: det.supportSummary || x.context,
        supportContact: det.coordinatorName || x.supportContact,
      }));
    } catch { /* prefill is optional */ }
  }

  const tasks = SERVICES[f.service].tasks;
  const otherChosen = f.tasks.some((t) => t.startsWith("Other"));
  const isChild = ageGroup === "Child / young person";
  const scheduled = f.timing !== SCHEDULE_TBC_LABEL;

  function stepError(i: number): string | null {
    if (i === 0) {
      if (!chosen) return "Choose a participant with current sourcing permission.";
      if (!f.authorityConfirmed) return "Confirm your current sourcing authority.";
      if (f.title.trim().length < 3 || !f.tasks.length || f.description.trim().length < 10) return "Add a title, service task and privacy-safe description.";
      if (otherChosen && !f.otherTask.trim()) return "Describe the other service requirement.";
      if (f.purpose === "Provider replacement / transfer" && !f.currentProvider.trim()) return "Record the current provider / transition status privately.";
      if (!f.contextReviewed) return "Confirm the support summary is participant or coordinator provided.";
      if (["Complex care", "Behaviour support assistance"].includes(f.service) && !f.context.trim()) return "Record the required specialist capability and the authorised support contact.";
      if (!f.seeking || !f.capabilities.length) return "Choose professional type and essential requirements.";
      if (isChild && !f.capabilities.includes("Working with Children Check")) return "Child-related support needs the relevant Working with Children Check.";
      if (!f.adminReviewed) return "Review the administrative pathway without implying funding approval.";
    }
    if (i === 1) {
      if (!f.deadline || new Date(f.deadline) <= new Date()) return "Choose a future response deadline.";
      if (scheduled && (!f.start || !f.end || new Date(f.start) <= new Date() || new Date(f.end) <= new Date(f.start))) return "Set a future start and a later end.";
      if (scheduled && new Date(f.deadline) > new Date(f.start)) return "The response deadline must be before the support starts.";
      if (f.recurrence === "Weekly" && !f.days.length) return "Choose the recurring days.";
      if (f.recurrence !== "One-time" && (!f.repeatUntil || new Date(f.repeatUntil) < new Date(scheduled ? f.start : f.deadline))) return "Set a valid recurrence end date.";
    }
    if (i === 2) {
      if (f.suburb.trim().length < 2 || !/^\d{4}$/.test(f.postcode)) return "Enter a suburb and four-digit postcode.";
      if (f.service === "Transport" && !f.transport.trim()) return "Record the transport requirement.";
      if ((f.visibility === "Workers only" && f.seeking === "Provider only") || (f.visibility === "Eligible providers" && f.seeking === "Worker only")) return "Professional type and visibility must agree.";
    }
    if (i === 3 && (!f.accurate || !f.shareConsent)) return "Confirm both declarations before publishing.";
    return null;
  }

  function payload(asDraft: boolean) {
    const taskText = f.tasks.map((t) => (t.startsWith("Other") && f.otherTask.trim() ? `${t}: ${f.otherTask.trim()}` : t));
    // Everything private stays in the Plan Manager's internal note.
    const privateNote = [
      f.caseReference && `Private case reference: ${f.caseReference}`,
      f.currentProvider && `Transition / current provider: ${f.currentProvider}`,
      f.context && `Private context: ${f.context}`,
      f.supportContact && `Authorised support contact: ${f.supportContact}`,
      f.privateLocation && `Private meeting / access details: ${f.privateLocation}`,
      `Invoice route: ${f.invoiceRoute}`, `Service agreement: ${f.agreement}`, `Rate arrangement: ${f.rateArrangement}`,
      f.privateAdmin && `Private administrative note: ${f.privateAdmin}`,
    ].filter(Boolean).join("\n");
    const recurring = f.recurrence !== "One-time";
    return {
      participantUserId: f.participantUserId, title: f.title.trim(),
      description: [f.description.trim(), f.publicSummary.trim() && `Capability summary: ${f.publicSummary.trim()}`].filter(Boolean).join("\n\n") || "Draft referral",
      category: SERVICES[f.service].category, suburb: f.suburb.trim(), state: stateFromPostcode(f.postcode, f.state), postcode: f.postcode,
      scheduleTbc: !scheduled, sharePhone: f.sharePhone,
      scheduledStartAt: scheduled && f.start ? new Date(f.start).toISOString() : "", scheduledEndAt: scheduled && f.end ? new Date(f.end).toISOString() : "",
      responseDeadline: f.deadline ? new Date(f.deadline).toISOString() : undefined,
      isRecurring: recurring, recurrenceDays: f.recurrence === "Daily" ? DAYS : f.days, recurrenceEnd: recurring && f.repeatUntil ? f.repeatUntil : undefined,
      supportType: f.purpose, tasks: taskText, fundingType: f.funding, adminNote: privateNote,
      visibility: VISIBILITY.find((v) => v.label === f.visibility)?.value ?? "ALL", declarations: f.accurate && f.shareConsent, asDraft,
      requirements: {
        service: f.service, seeking: f.seeking, capabilities: f.capabilities, language: f.language || null, continuity: f.continuity,
        deliverySetting: f.delivery, searchRadius: f.radius, transport: f.transport || null, preferences: f.preferences || null,
        participantDisplay: f.identity, repeat: f.recurrence,
        ageGroup: isChild ? "CHILD" : "ADULT", childScreening: f.capabilities.includes("Working with Children Check"),
      },
    };
  }

  async function submit(asDraft: boolean) {
    if (!asDraft) {
      for (let i = 0; i < 4; i++) { const e = stepError(i); if (e) { setStep(i); setMsg({ ok: false, text: e }); return; } }
    } else if (!f.participantUserId || f.title.trim().length < 3 || (scheduled && (!f.start || !f.end)) || f.suburb.trim().length < 2) {
      setMsg({ ok: false, text: scheduled ? "A draft needs the participant, title, start, end and suburb." : "A draft needs the participant, title and suburb." }); return;
    }
    setBusy(true); setMsg(null);
    try {
      const r = edit
        ? await api.put<{ job: { id: string } }>(`/pm/referral/${edit.id}`, payload(asDraft))
        : await api.post<{ job: { id: string } }>("/pm/referral", payload(asDraft));
      router.push(asDraft && !edit ? "/referrals" : `/pm/referrals/${r.job.id}`);
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not save the referral" }); setBusy(false); }
  }

  function next() {
    const e = stepError(step);
    if (e) { setMsg({ ok: false, text: e }); return; }
    if (step < 3) setStep(step + 1); else void submit(false);
  }

  const check = (checked: boolean, onChange: (v: boolean) => void, text: string) => (
    <label className="pd-checkline"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />{text}</label>
  );
  const row = (k: string, v: string) => <div key={k} className="flex gap-6 border-b border-[#eef0f4] py-2 text-sm"><dt className="w-44 shrink-0 text-[#69707e]">{k}</dt><dd className="m-0 whitespace-pre-wrap text-[#17181d]">{v || "—"}</dd></div>;
  const vis = VISIBILITY.find((v) => v.label === f.visibility);

  return (
    <>
      <PageHeader title={edit ? (edit.live ? "Edit referral" : "Continue draft referral") : "Post Referral Request"} description="Authorised provider sourcing and administrative coordination." />
      <div className="ws-page">
        <Notice msg={msg} />
        <div className="grid gap-5 lg:grid-cols-[200px_minmax(0,1fr)]">
          <nav className="pd-panel pd-panel-pad" aria-label="Referral steps">
            <ol className="m-0 list-none space-y-1 p-0">{STEPS.map((s, i) => (
              <li key={s}><button type="button" onClick={() => { if (i < step) { setMsg(null); setStep(i); } }}
                className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm ${i === step ? "bg-[#fff0f5] font-semibold text-[#c91355]" : i < step ? "text-[#17181d]" : "text-[#9095a0]"}`}>
                <span className="flex h-6 w-6 items-center justify-center rounded-full border text-xs">{i + 1}</span>{s}</button></li>
            ))}</ol>
          </nav>

          <section className="pd-panel pd-panel-pad">
            <div className="mb-4 flex items-center justify-between"><h2 className="m-0 text-lg font-semibold text-[#17181d]">{step + 1}. {STEPS[step]}</h2><small className="text-[#69707e]">{step + 1} / 4</small></div>

            {step === 0 && (cases === null ? <p className="text-sm text-[#69707e]">Loading cases…</p> : eligible.length === 0 ? (
              <div className="pd-empty"><h3>No case with sourcing authority</h3><p>A participant must approve the Source permission before you can post a referral for them.</p><Link href="/pm/cases" className="pd-btn pd-btn-primary">Add participant</Link></div>
            ) : (
              <>
                <Section title="Participant & authority">
                  <label className="pd-form-field">Participant case *
                    <select value={f.participantUserId} disabled={!!edit?.live} onChange={(e) => void choose(e.target.value)}><option value="">Choose participant</option>{eligible.map((c) => <option key={c.participant.id} value={c.participant.id}>{c.participant.name}{c.participant.suburb ? ` · ${c.participant.suburb}` : ""}</option>)}</select>
                  </label>
                  <label className="pd-form-field">Private case reference<input value={f.caseReference} onChange={(e) => set({ caseReference: e.target.value })} /></label>
                  {check(f.authorityConfirmed, (v) => set({ authorityConfirmed: v }), "I have current authority to assist with service sourcing for this participant.")}
                  <Link href="/pm/cases" className="pd-btn pd-btn-sm">Add participant</Link>
                </Section>
                <Section title="Service need">
                  <label className="pd-form-field">Referral title *<input value={f.title} maxLength={200} onChange={(e) => set({ title: e.target.value })} /><small className="font-normal text-[#69707e]">Do not include participant identity, exact address or clinical details.</small></label>
                  <div className="grid gap-x-4 sm:grid-cols-2">
                    <label className="pd-form-field">Purpose *<select value={f.purpose} onChange={(e) => set({ purpose: e.target.value })}>{PURPOSES.map((p) => <option key={p}>{p}</option>)}</select></label>
                    <label className="pd-form-field">Service category *<select value={f.service} onChange={(e) => set({ service: e.target.value, tasks: [] })}>{Object.keys(SERVICES).map((s) => <option key={s}>{s}</option>)}</select><TermHelp text={`Service category ${Object.keys(SERVICES).join(" ")}`} /></label>
                  </div>
                  <div className="mb-3 grid gap-1 sm:grid-cols-2">{tasks.map((t) => (
                    <label key={t} className="flex items-center gap-2 text-sm text-[#17181d]"><input type="checkbox" checked={f.tasks.includes(t)} onChange={(e) => set({ tasks: e.target.checked ? [...f.tasks, t] : f.tasks.filter((x) => x !== t) })} />{t}</label>
                  ))}</div>
                  {otherChosen && <label className="pd-form-field">Other service requirement *<input value={f.otherTask} onChange={(e) => set({ otherTask: e.target.value })} /></label>}
                  <label className="pd-form-field">Public service need description *<textarea rows={3} value={f.description} onChange={(e) => set({ description: e.target.value })} /></label>
                  {f.purpose === "Provider replacement / transfer" && <label className="pd-form-field">Private transition / current provider status *<textarea rows={2} value={f.currentProvider} onChange={(e) => set({ currentProvider: e.target.value })} /></label>}
                </Section>
                <Section title="Participant context">
                  <label className="pd-form-field">Private participant or coordinator supplied context<textarea rows={2} value={f.context} onChange={(e) => set({ context: e.target.value })} /><small className="font-normal text-[#69707e]">Identify the source of current support instructions and the appropriate support contact. The Plan Manager is not asked to clinically assess the participant.</small></label>
                  <label className="pd-form-field">Authorised support contact<input value={f.supportContact} onChange={(e) => set({ supportContact: e.target.value })} /></label>
                  {check(f.contextReviewed, (v) => set({ contextReviewed: v }), "I have reviewed the supplied context and will refer specialist or safety questions to the authorised support contact.")}
                  <p className="m-0 text-xs text-[#69707e]">Immediate health or safety concerns require the appropriate emergency or support response. A sourcing referral is not emergency care.</p>
                </Section>
                <Section title="Professional requirements">
                  <label className="pd-form-field">Seeking *<select value={f.seeking} onChange={(e) => set({ seeking: e.target.value })}>{SEEKING.map((s) => <option key={s}>{s}</option>)}</select></label>
                  <p className="m-0 mb-2 text-sm font-semibold text-[#17181d]">Essential capabilities and administration</p>
                  <div className="mb-3 grid gap-1 sm:grid-cols-2">{CAPABILITIES.map((c) => (
                    <label key={c} className="flex items-center gap-2 text-sm text-[#17181d]"><input type="checkbox" checked={f.capabilities.includes(c)} onChange={(e) => set({ capabilities: e.target.checked ? [...f.capabilities, c] : f.capabilities.filter((x) => x !== c) })} />{c}</label>
                  ))}</div>
                </Section>
                <Section title="Administrative readiness">
                  <div className="grid gap-x-4 sm:grid-cols-2">
                    <label className="pd-form-field">Funding route *<select value={f.funding} onChange={(e) => set({ funding: e.target.value })}>{FUNDING.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select><TermHelp text={`Funding route ${FUNDING.map(([, l]) => l).join(" ")}`} /></label>
                    <label className="pd-form-field">External invoice route *<select value={f.invoiceRoute} onChange={(e) => set({ invoiceRoute: e.target.value })}>{INVOICE.map((x) => <option key={x}>{x}</option>)}</select></label>
                    <label className="pd-form-field">Service agreement requirement *<select value={f.agreement} onChange={(e) => set({ agreement: e.target.value })}>{AGREEMENT.map((x) => <option key={x}>{x}</option>)}</select></label>
                    <label className="pd-form-field">Rate arrangement *<select value={f.rateArrangement} onChange={(e) => set({ rateArrangement: e.target.value })}>{RATE.map((x) => <option key={x}>{x}</option>)}</select></label>
                  </div>
                  {check(f.adminReviewed, (v) => set({ adminReviewed: v }), "I have reviewed the administrative route. This does not approve funding, approve an invoice or authorise payment.")}
                  <p className="m-0 text-xs text-[#69707e]">Shiftify records agreement and billing-contact readiness only. It does not create support invoices, process claims, approve funding or transfer support payments.</p>
                </Section>
                <MoreDetails filled={!!(f.language || f.preferences || f.privateAdmin || f.publicSummary)}>
                  <div className="grid gap-x-4 sm:grid-cols-2">
                    <label className="pd-form-field">Language / cultural requirement<input value={f.language} onChange={(e) => set({ language: e.target.value })} /></label>
                    <label className="pd-form-field">Communication and continuity preferences<input value={f.preferences} onChange={(e) => set({ preferences: e.target.value })} /></label>
                    <label className="pd-form-field">Continuity preference<select value={f.continuity} onChange={(e) => set({ continuity: e.target.value })}>{CONTINUITY.map((c) => <option key={c}>{c}</option>)}</select></label>
                  </div>
                  <label className="pd-form-field">Private administrative note<textarea rows={2} value={f.privateAdmin} onChange={(e) => set({ privateAdmin: e.target.value })} /></label>
                  <label className="pd-form-field">Public capability / suitability summary<textarea rows={2} value={f.publicSummary} onChange={(e) => set({ publicSummary: e.target.value })} /><small className="font-normal text-[#69707e]">Describe essential experience and capability without diagnoses or personal identifiers.</small></label>
                </MoreDetails>
              </>
            ))}

            {step === 1 && (
              <Section title="Timing">
                <label className="pd-form-field">Timing *
                  <select value={f.timing} onChange={(e) => set({ timing: e.target.value })}>{TIMING.map((t) => <option key={t}>{t}</option>)}</select>
                </label>
                <QuickSchedule start={f.start} end={f.end} onPick={(v) => set({ ...v, timing: TIMING[1] })} />
                <div className="grid gap-x-4 sm:grid-cols-2">
                  {scheduled && <label className="pd-form-field">Proposed support start *<input type="datetime-local" value={f.start} onChange={(e) => set({ start: e.target.value })} /></label>}
                  {scheduled && <label className="pd-form-field">Proposed support end *<input type="datetime-local" value={f.end} onChange={(e) => set({ end: e.target.value })} /></label>}
                  <label className="pd-form-field">Response deadline *<input type="datetime-local" value={f.deadline} onChange={(e) => set({ deadline: e.target.value })} /></label>
                  <label className="pd-form-field">Repeat pattern<select value={f.recurrence} onChange={(e) => set({ recurrence: e.target.value })}>{["One-time", "Weekly", "Daily"].map((x) => <option key={x}>{x}</option>)}</select></label>
                </div>
                <div className="mb-3 flex flex-wrap gap-2">{DAYS.map((d) => (
                  <label key={d} className={`cursor-pointer rounded-full border px-3 py-1.5 text-xs font-semibold ${f.days.includes(d) ? "border-[#c91355] bg-[#fff0f5] text-[#c91355]" : "border-[#e4e6ed] bg-white text-[#555a68]"}`}>
                    <input type="checkbox" className="sr-only" checked={f.days.includes(d)} onChange={(e) => set({ days: e.target.checked ? [...f.days, d] : f.days.filter((x) => x !== d) })} />{d}
                  </label>
                ))}</div>
                {f.recurrence !== "One-time" && <label className="pd-form-field">Repeat until *<input type="date" value={f.repeatUntil} onChange={(e) => set({ repeatUntil: e.target.value })} /></label>}
                <p className="m-0 flex flex-wrap items-center gap-2 text-sm text-[#69707e]">
                  {scheduled ? (
                    <>
                      {f.start && <>Timing category: <TierBadge urgency={band(f.start)} /></>}
                      Last Minute: now–2 h; Urgent: over 2–6 h; Short Notice: over 6–48 h; Routine: over 48 h. These describe the required start, not a fulfilment guarantee.
                    </>
                  ) : "Discovery requests with an undecided schedule are not given an immediate-start category. The response deadline governs follow-up; it does not guarantee support."}
                </p>
              </Section>
            )}

            {step === 2 && (
              <>
                <Section title="Location">
                  {check(f.sharePhone, (v) => set({ sharePhone: v }), "Share my phone number with professionals I shortlist or select. Otherwise they use in-app messages only.")}
                  <div className="grid gap-x-4 sm:grid-cols-2">
                    <label className="pd-form-field">Suburb *<input value={f.suburb} onChange={(e) => set({ suburb: e.target.value })} /></label>
                    <label className="pd-form-field">Postcode *<input inputMode="numeric" maxLength={4} value={f.postcode} onChange={(e) => set({ postcode: e.target.value.replace(/\D/g, "") })} /></label>
                    <label className="pd-form-field">Delivery setting<select value={f.delivery} onChange={(e) => set({ delivery: e.target.value })}>{DELIVERY.map((x) => <option key={x}>{x}</option>)}</select></label>
                  </div>
                  {f.service === "Transport" && <label className="pd-form-field">Transport and accessibility requirement *<input value={f.transport} onChange={(e) => set({ transport: e.target.value })} /></label>}
                </Section>
                <Section title="Visibility">
                  <div className="grid gap-x-4 sm:grid-cols-2">
                    <label className="pd-form-field">Who can see and respond? *
                      <select value={f.visibility} onChange={(e) => set({ visibility: e.target.value })}>{VISIBILITY.map((v) => <option key={v.label}>{v.label}</option>)}</select>
                    </label>
                    <label className="pd-form-field">Participant display<select value={f.identity} onChange={(e) => set({ identity: e.target.value })}>{["Initials only", "Anonymous participant"].map((x) => <option key={x}>{x}</option>)}</select></label>
                  </div>
                  <p className="m-0 mb-3 text-xs text-[#69707e]">Never publish full participant names, contact details, funding identifiers, exact address or private administrative / care notes. Preferred network status is an internal choice, not a Shiftify endorsement.</p>
                  <div className="rounded-lg border border-[#e4e6ed] bg-[#f8f9fb] p-4 text-sm">
                    <p className="m-0 mb-1 text-xs font-semibold uppercase text-[#69707e]">Public preview</p>
                    <p className="m-0 font-semibold text-[#17181d]">{f.title || "Referral title"}</p>
                    <p className="m-0 text-[#555a68]">{f.identity === "Anonymous participant" ? "Participant" : chosen ? chosen.participant.name.split(/\s+/).map((w) => w[0]).join(".") + "." : "Participant"} · {f.suburb || "Suburb"}</p>
                    <p className="m-0 text-[#555a68]">{f.service}{f.publicSummary ? ` · ${f.publicSummary}` : ""}</p>
                  </div>
                </Section>
                <MoreDetails filled={!!f.privateLocation}>
                  <label className="pd-form-field">Private meeting / access details<textarea rows={2} value={f.privateLocation} onChange={(e) => set({ privateLocation: e.target.value })} /><small className="font-normal text-[#69707e]">Optional at discovery. Exact location is shared only when necessary and authorised, never on the public board.</small></label>
                  <label className="pd-form-field">Professional search reach<select value={f.radius} onChange={(e) => set({ radius: e.target.value })}>{RADIUS.map((x) => <option key={x}>{x}</option>)}</select></label>
                </MoreDetails>
              </>
            )}

            {step === 3 && (
              <>
                <div className="mb-4 rounded-lg border border-[#e4e6ed] p-4">
                  <p className="m-0 mb-2 text-xs font-semibold uppercase text-[#69707e]">Public referral summary</p>
                  <dl className="m-0">{[
                    row("Referral", f.title), row("Service", `${f.service} · ${f.tasks.join(", ")}`), row("Timing", scheduled ? `${fmt(f.start)} — ${fmt(f.end)}` : SCHEDULE_TBC_LABEL),
                    row("Response deadline", fmt(f.deadline)), row("Location", `${f.suburb} ${f.postcode}`), row("Seeking", f.seeking),
                    row("Requirements", f.capabilities.join(", ")), row("Administrative route", `${f.agreement} · ${f.invoiceRoute}`), row("Visibility", vis?.label ?? f.visibility),
                  ]}</dl>
                </div>
                <div className="mb-4 rounded-lg border border-[#f3c1d3] bg-[#fff8fb] p-4">
                  <p className="m-0 mb-2 text-xs font-semibold uppercase text-[#c91355]">Private case information</p>
                  <dl className="m-0">{[row("Participant", chosen?.participant.name ?? ""), row("Authority", authority), row("Private context", f.context), row("Private administration", f.privateAdmin)]}</dl>
                </div>
                {check(f.accurate, (v) => set({ accurate: v }), "I confirm the referral reflects the participant-provided needs and the information is accurate to the best of my knowledge.")}
                {check(f.shareConsent, (v) => set({ shareConsent: v }), "I have permission to share the public summary and necessary referral information, while keeping private records separate.")}
              </>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#eef0f4] pt-4">
              {step > 0
                ? <button type="button" className="pd-btn" disabled={busy} onClick={() => { setMsg(null); setStep(step - 1); }}>Back</button>
                : <Link href="/referrals" className="pd-btn">Cancel</Link>}
              <div className="pd-buttons">
                {!edit?.live && <button type="button" className="pd-btn" disabled={busy} onClick={() => submit(true)}>Save draft</button>}
                <button type="button" className="pd-btn pd-btn-primary" disabled={busy} onClick={next}>{busy ? "Saving…" : step === 3 ? (edit?.live ? "Publish changes" : "Publish referral request") : "Continue"}</button>
              </div>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
