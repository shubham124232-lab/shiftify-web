"use client";

// Plan Manager "Post Referral Request" (client guide, 5 Nov 2026): nine steps with Continue, Back and Save draft —
// participant and authority → service and tasks → timing → location → context → requirements → administrative
// readiness → visibility → review and publish. Public summaries never include full names, funding identifiers,
// exact address, contact details or private notes.
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { JOB_CATEGORIES } from "@/lib/constants/categories";
import { Notice, type PmCaseRow } from "@/components/pm/pm-shared";
import { QuickDateTimeChips, QuickDurationChips } from "@/components/jobs/post/shared";

// Client guides (18 Nov 2026): What → When → Where → Review. Steps 5–8 are optional "Add more details" screens
// (their defaults are valid), reached from Review or by tapping the step.
const STEPS = ["What · Participant & authority", "What · Service & tasks", "When · Timing", "Where · Location", "Details · Context", "Details · Requirements", "Details · Administrative readiness", "Details · Visibility", "Review & publish"];
const OPTIONAL_STEPS = [4, 5, 6, 7];
const STATES = ["ACT", "NSW", "NT", "QLD", "SA", "TAS", "VIC", "WA"];
const SUPPORT_TYPES = ["Standard support option", "Service gap", "Replacement or transfer", "Temporary bridging", "Provider comparison", "Housing / SIL / SDA introduction", "Administration-ready professional"];
const TASKS = ["Personal care", "Community access", "Domestic assistance", "Transport", "Meal preparation", "Medication prompts", "Social participation", "Overnight support"];
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const FUNDING = [{ v: "PLAN_MANAGED", l: "Plan-managed" }, { v: "SELF_MANAGED", l: "Self-managed" }, { v: "NDIA_MANAGED", l: "NDIA-managed" }, { v: "PRIVATE", l: "Private" }, { v: "DISCUSS", l: "Unknown / to be confirmed" }];
const VISIBILITY = [{ v: "ALL", l: "Providers and independent workers" }, { v: "PROVIDERS_ONLY", l: "Providers only" }, { v: "WORKERS_ONLY", l: "Independent workers only" }, { v: "VERIFIED", l: "Verified professionals only" }];

const band = (iso: string) => {
  if (!iso) return null;
  const h = (new Date(iso).getTime() - Date.now()) / 3600000;
  return h <= 2 ? "Last Min" : h <= 6 ? "Urgent" : h <= 48 ? "Short Notice" : "Routine";
};

export default function PostReferralPage() {
  const router = useRouter();
  const [cases, setCases] = useState<PmCaseRow[] | null>(null);
  const [step, setStep] = useState(0);
  const [moreDetails, setMoreDetails] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [f, setF] = useState({
    participantUserId: "", supportType: SUPPORT_TYPES[0], category: "", title: "", description: "", tasks: [] as string[],
    scheduledStartAt: "", scheduledEndAt: "", responseDeadline: "", isRecurring: false, recurrenceDays: [] as string[], recurrenceEnd: "", discovery: false,
    suburb: "", postcode: "", state: "NSW", context: "",
    providerType: "Any", transport: false, specialist: "", ageGroup: "ADULT", childScreening: false,
    fundingType: "PLAN_MANAGED", adminNote: "", visibility: "ALL", declarations: false,
  });
  const set = (k: keyof typeof f, v: unknown) => setF((x) => ({ ...x, [k]: v }));

  useEffect(() => {
    api.get<{ cases: PmCaseRow[] }>("/pm/cases").then((r) => {
      setCases(r.cases ?? []);
      const want = new URLSearchParams(window.location.search).get("participant");
      if (want) setF((x) => ({ ...x, participantUserId: want }));
    }).catch(() => setCases([]));
  }, []);
  const eligible = useMemo(() => (cases ?? []).filter((c) => c.permissionStatus === "APPROVED" && c.approvedPermissions.includes("SOURCE") && !c.archived), [cases]);
  const chosen = eligible.find((c) => c.participant.id === f.participantUserId);

  // Per-step validation (publish validation repeats on the server).
  function stepError(i: number): string | null {
    switch (i) {
      case 0: return chosen ? null : "Choose a participant whose approved permissions include sourcing.";
      case 1: return !f.category ? "Choose a service." : f.title.trim().length < 3 ? "Add a short referral title." : f.tasks.length === 0 ? "Choose at least one task." : f.description.trim().length < 10 ? "Describe the support needed." : null;
      case 2: {
        if (!f.scheduledStartAt || !f.scheduledEndAt) return "Add a start and end.";
        if (new Date(f.scheduledEndAt) <= new Date(f.scheduledStartAt)) return "The end must be after the start.";
        if (new Date(f.scheduledStartAt) <= new Date()) return "The start must be in the future.";
        if (!f.responseDeadline || new Date(f.responseDeadline) >= new Date(f.scheduledStartAt) || new Date(f.responseDeadline) <= new Date()) return "Set a future response deadline before the start time.";
        if (f.isRecurring && (!f.recurrenceEnd || new Date(f.recurrenceEnd) <= new Date(f.scheduledStartAt))) return "Add a recurrence end date after the first start.";
        return null;
      }
      case 3: return f.suburb.trim().length < 2 ? "Add the suburb." : !/^\d{4}$/.test(f.postcode.trim()) ? "Add a 4-digit postcode." : null;
      case 5: return f.ageGroup === "CHILD" && !f.childScreening ? "Working with children screening is required for a child participant." : null;
      case 7: return f.visibility ? null : "Choose who can see this referral.";
      case 8: return f.declarations ? null : "Confirm the sharing declarations.";
      default: return null;
    }
  }

  function payload(asDraft: boolean) {
    const description = [f.description.trim(), f.context.trim() && `Context (shared with permission): ${f.context.trim()}`].filter(Boolean).join("\n\n");
    return {
      participantUserId: f.participantUserId, title: f.title.trim(), description, category: f.category, suburb: f.suburb.trim(), state: f.state, postcode: f.postcode.trim(),
      scheduledStartAt: f.scheduledStartAt ? new Date(f.scheduledStartAt).toISOString() : "", scheduledEndAt: f.scheduledEndAt ? new Date(f.scheduledEndAt).toISOString() : "",
      responseDeadline: f.responseDeadline ? new Date(f.responseDeadline).toISOString() : undefined,
      isRecurring: f.isRecurring, recurrenceDays: f.recurrenceDays, recurrenceEnd: f.recurrenceEnd || undefined, discovery: f.discovery,
      supportType: f.supportType, tasks: f.tasks, fundingType: f.fundingType, adminNote: f.adminNote, visibility: f.visibility, declarations: f.declarations, asDraft,
      requirements: { providerType: f.providerType, transport: f.transport, specialist: f.specialist || null, ageGroup: f.ageGroup, childScreening: f.childScreening },
    };
  }

  async function submit(asDraft: boolean) {
    if (!asDraft) { for (let i = 0; i < STEPS.length; i++) { const e = stepError(i); if (e) { setStep(i); setMsg({ ok: false, text: e }); return; } } }
    else if (!f.participantUserId || !f.category || !f.title.trim() || !f.scheduledStartAt || !f.scheduledEndAt || !f.suburb.trim()) {
      setMsg({ ok: false, text: "A draft needs the participant, service, title, start, end and suburb." }); return;
    }
    setBusy(true); setMsg(null);
    try {
      const r = await api.post<{ job: { id: string } }>("/pm/referral", { ...payload(asDraft), description: payload(asDraft).description || "Draft referral" });
      router.push(`/jobs/${r.job.id}`);
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not save the referral" }); setBusy(false); }
  }

  const next = () => {
    const e = stepError(step); if (e) { setMsg({ ok: false, text: e }); return; }
    setMsg(null);
    setStep((s) => (!moreDetails && s === 3 ? STEPS.length - 1 : Math.min(s + 1, STEPS.length - 1)));
  };
  const catLabel = JOB_CATEGORIES.find((c) => c.value === f.category)?.label ?? "—";

  return (
    <>
      <PageHeader title="Post Referral Request" description="Review public versus private information, then publish under current authority and an active Basic plan." />
      <div className="ws-page">
        <Notice msg={msg} />
        <ol className="mb-5 flex list-none flex-wrap gap-2 p-0">
          {STEPS.map((s, i) => (
            <li key={s}><button type="button" onClick={() => { if (i < step || OPTIONAL_STEPS.includes(i)) { if (OPTIONAL_STEPS.includes(i)) setMoreDetails(true); setStep(i); } }} className={`rounded-full border px-3 py-1 text-xs font-semibold ${i === step ? "border-[#c91355] bg-[#fff0f5] text-[#c91355]" : i < step ? "border-[#e4e6ed] bg-white text-[#17181d]" : "border-[#e4e6ed] bg-white text-[#9095a0]"}`}>{i + 1}. {s}</button></li>
          ))}
        </ol>
        <section className="pd-panel pd-panel-pad">
          <h2 className="m-0 mb-4 text-lg font-extrabold text-[#17181d]">{step + 1}. {STEPS[step]}</h2>

          {step === 0 && (cases === null ? <p className="text-sm text-[#69707e]">Loading cases…</p> : eligible.length === 0 ? (
            <div className="pd-empty"><h3>No case with sourcing authority</h3><p>A participant must approve the Source permission before you can post a referral for them.</p><Link href="/pm/cases" className="pd-btn pd-btn-primary">Participant Cases</Link></div>
          ) : (
            <>
              <label className="pd-form-field">Participant *
                <select value={f.participantUserId} onChange={(e) => set("participantUserId", e.target.value)}><option value="">Choose a participant</option>{eligible.map((c) => <option key={c.participant.id} value={c.participant.id}>{c.participant.name}{c.participant.suburb ? ` · ${c.participant.suburb}` : ""}</option>)}</select>
              </label>
              {chosen && <p className="m-0 rounded-md bg-[#f5f6f9] p-3 text-sm text-[#17181d]">Current authority: approved{chosen.fundingRoute ? ` · ${chosen.fundingRoute}` : ""}. Sourcing permission is in place.</p>}
            </>
          ))}

          {step === 1 && (
            <>
              <div className="grid gap-x-4 sm:grid-cols-2">
                <label className="pd-form-field">Support type<select value={f.supportType} onChange={(e) => set("supportType", e.target.value)}>{SUPPORT_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
                <label className="pd-form-field">Service *<select value={f.category} onChange={(e) => set("category", e.target.value)}><option value="">Choose a service</option>{JOB_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select></label>
              </div>
              <label className="pd-form-field">Referral title *<input value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="e.g. Local community access provider options" /></label>
              <p className="m-0 mb-2 text-sm font-semibold">Tasks *</p>
              <div className="mb-4 grid gap-1 sm:grid-cols-2">{TASKS.map((t) => <label key={t} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.tasks.includes(t)} onChange={(e) => set("tasks", e.target.checked ? [...f.tasks, t] : f.tasks.filter((x) => x !== t))} />{t}</label>)}</div>
              <label className="pd-form-field">Public description *<textarea rows={4} value={f.description} onChange={(e) => set("description", e.target.value)} placeholder="Describe the support needed. No names, identifiers or addresses." /></label>
            </>
          )}

          {step === 2 && (
            <>
              <div className="grid gap-x-4 sm:grid-cols-2">
                <label className="pd-form-field">Start *<QuickDateTimeChips value={f.scheduledStartAt} onChange={(v) => set("scheduledStartAt", v)} /><input type="datetime-local" value={f.scheduledStartAt} onChange={(e) => set("scheduledStartAt", e.target.value)} /></label>
                <label className="pd-form-field">End *{f.scheduledStartAt && <QuickDurationChips value={f.scheduledStartAt && f.scheduledEndAt ? String((new Date(f.scheduledEndAt).getTime() - new Date(f.scheduledStartAt).getTime()) / 3600000) : ""} onChange={(h) => {
                  const e = new Date(new Date(f.scheduledStartAt).getTime() + parseFloat(h) * 3600000); const p = (n: number) => String(n).padStart(2, "0");
                  set("scheduledEndAt", `${e.getFullYear()}-${p(e.getMonth() + 1)}-${p(e.getDate())}T${p(e.getHours())}:${p(e.getMinutes())}`);
                }} />}<input type="datetime-local" value={f.scheduledEndAt} onChange={(e) => set("scheduledEndAt", e.target.value)} /></label>
                <label className="pd-form-field">Response deadline *<input type="datetime-local" value={f.responseDeadline} onChange={(e) => set("responseDeadline", e.target.value)} /></label>
              </div>
              {band(f.scheduledStartAt) && <p className="m-0 mb-3 text-sm text-[#17181d]">Timing band: <strong>{band(f.scheduledStartAt)}</strong> (from the start time).</p>}
              <label className="pd-checkline"><input type="checkbox" checked={f.discovery} onChange={(e) => set("discovery", e.target.checked)} />Schedule to be agreed — show a Discovery label and use the response deadline</label>
              <label className="pd-checkline"><input type="checkbox" checked={f.isRecurring} onChange={(e) => set("isRecurring", e.target.checked)} />Recurring support</label>
              {f.isRecurring && (
                <>
                  <div className="mb-3 flex flex-wrap gap-3">{DAYS.map((d) => <label key={d} className="flex items-center gap-1 text-sm"><input type="checkbox" checked={f.recurrenceDays.includes(d)} onChange={(e) => set("recurrenceDays", e.target.checked ? [...f.recurrenceDays, d] : f.recurrenceDays.filter((x) => x !== d))} />{d}</label>)}</div>
                  <label className="pd-form-field">Recurrence end date *<input type="date" value={f.recurrenceEnd} onChange={(e) => set("recurrenceEnd", e.target.value)} /></label>
                </>
              )}
            </>
          )}

          {step === 3 && (
            <div className="grid gap-x-4 sm:grid-cols-3">
              <label className="pd-form-field">Suburb *<input value={f.suburb} onChange={(e) => set("suburb", e.target.value)} /></label>
              <label className="pd-form-field">Postcode *<input value={f.postcode} onChange={(e) => set("postcode", e.target.value)} inputMode="numeric" maxLength={4} /></label>
              <label className="pd-form-field">State<select value={f.state} onChange={(e) => set("state", e.target.value)}>{STATES.map((s) => <option key={s}>{s}</option>)}</select></label>
              <p className="m-0 text-xs text-[#69707e] sm:col-span-3">Only the suburb is shown publicly. The exact address is never part of a referral summary.</p>
            </div>
          )}

          {step === 4 && (
            <label className="pd-form-field">Context approved for sharing<textarea rows={4} value={f.context} onChange={(e) => set("context", e.target.value)} placeholder="Relay only participant- or coordinator-approved information. Plan Managers don't create clinical assessments." /></label>
          )}

          {step === 5 && (
            <>
              <div className="grid gap-x-4 sm:grid-cols-2">
                <label className="pd-form-field">Professional type<select value={f.providerType} onChange={(e) => set("providerType", e.target.value)}>{["Any", "Registered provider", "Unregistered provider", "Independent worker"].map((t) => <option key={t}>{t}</option>)}</select></label>
                <label className="pd-form-field">Participant age group<select value={f.ageGroup} onChange={(e) => set("ageGroup", e.target.value)}><option value="ADULT">Adult</option><option value="OLDER_ADULT">Older adult</option><option value="TEENAGER">Teenager</option><option value="CHILD">Child</option></select></label>
              </div>
              <label className="pd-checkline"><input type="checkbox" checked={f.transport} onChange={(e) => set("transport", e.target.checked)} />Transport required</label>
              {f.ageGroup === "CHILD" && <label className="pd-checkline"><input type="checkbox" checked={f.childScreening} onChange={(e) => set("childScreening", e.target.checked)} />Working with children screening required *</label>}
              <label className="pd-form-field">Specialist requirements<input value={f.specialist} onChange={(e) => set("specialist", e.target.value)} placeholder="e.g. Manual handling, behaviour support plan experience" /></label>
            </>
          )}

          {step === 6 && (
            <>
              <label className="pd-form-field">Funding route<select value={f.fundingType} onChange={(e) => set("fundingType", e.target.value)}>{FUNDING.map((x) => <option key={x.v} value={x.v}>{x.l}</option>)}</select></label>
              <label className="pd-form-field">Private administration note<textarea rows={3} value={f.adminNote} onChange={(e) => set("adminNote", e.target.value)} placeholder="Invoice route, readiness documents… never shown publicly." /></label>
              <p className="m-0 text-xs text-[#69707e]">No invoices or payments are processed. Funding identifiers are never shown publicly.</p>
            </>
          )}

          {step === 7 && (
            <div className="space-y-2">{VISIBILITY.map((v) => <label key={v.v} className="flex items-center gap-2 text-sm"><input type="radio" name="vis" checked={f.visibility === v.v} onChange={() => set("visibility", v.v)} />{v.l}</label>)}</div>
          )}

          {step === 8 && !moreDetails && (
            <details className="mb-4 rounded-xl border border-[#e4e6ed] bg-[#f5f6f9] p-4">
              <summary className="flex min-h-[44px] cursor-pointer items-center text-[15px] font-semibold text-[#17181d]">Add more details (optional)</summary>
              <p className="m-0 mb-3 text-sm text-[#69707e]">You can publish now. Context, requirements, administrative readiness and visibility use sensible defaults.</p>
              <div className="flex flex-wrap gap-2">
                {OPTIONAL_STEPS.map((i) => (
                  <button key={i} type="button" className="pd-btn" onClick={() => { setMoreDetails(true); setStep(i); }}>+ {STEPS[i].replace("Details · ", "")}</button>
                ))}
              </div>
            </details>
          )}
          {step === 8 && (
            <>
              <div className="mb-4 rounded-xl border border-[#e4e6ed] p-4">
                <p className="m-0 mb-1 text-xs font-bold uppercase tracking-[1px] text-[#8a8d98]">Public summary</p>
                <strong className="block text-base text-[#17181d]">{f.title || "Untitled referral"}</strong>
                <p className="m-0 mt-1 text-sm text-[#69707e]">{catLabel} · {f.suburb || "Suburb"} {f.postcode} · {f.discovery ? "Discovery — schedule to be agreed" : band(f.scheduledStartAt) ?? "Timing"}{f.isRecurring ? " · Recurring" : ""}</p>
                <p className="m-0 mt-2 whitespace-pre-line text-sm text-[#17181d]">{f.description}</p>
                <p className="m-0 mt-2 text-xs text-[#69707e]">Tasks: {f.tasks.join(", ") || "—"}</p>
              </div>
              <div className="mb-4 rounded-xl border border-dashed border-[#e4e6ed] p-4">
                <p className="m-0 mb-1 text-xs font-bold uppercase tracking-[1px] text-[#8a8d98]">Private — not published</p>
                <p className="m-0 text-sm text-[#17181d]">Participant: {chosen?.participant.name ?? "—"} · Funding: {FUNDING.find((x) => x.v === f.fundingType)?.l}{f.adminNote ? ` · Admin note recorded` : ""}{f.context ? " · Shared context added to the description" : ""}</p>
              </div>
              <label className="pd-checkline"><input type="checkbox" checked={f.declarations} onChange={(e) => set("declarations", e.target.checked)} />
                I confirm current participant authority, that only approved information is shared, and that the public summary excludes full names, funding identifiers, exact address, contact details and private notes.</label>
            </>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#eef0f4] pt-4">
            <button type="button" className="pd-btn" disabled={busy} onClick={() => submit(true)}>Save draft</button>
            <div className="pd-buttons">
              {step > 0 && <button type="button" className="pd-btn" onClick={() => { setMsg(null); setStep((s) => (!moreDetails && s === STEPS.length - 1 ? 3 : s - 1)); }}>Back</button>}
              {step < STEPS.length - 1 ? <button type="button" className="pd-btn pd-btn-primary" onClick={next}>Continue</button>
                : <button type="button" className="pd-btn pd-btn-primary" disabled={busy} onClick={() => submit(false)}>{busy ? "Publishing…" : "Publish referral"}</button>}
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
