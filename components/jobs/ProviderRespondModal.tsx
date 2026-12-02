"use client";

// Provider journey PR-RP01–RP05 — "Respond as Provider". This is an ORGANISATION response, not the
// Support Worker Connect window. Six steps in the approved demo's popup: Serviceability, Capability and coverage,
// Commercial and delivery, Provider introduction, Supporting evidence, Review.

import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { ModalShell, ShiftPassPrompt } from "@/components/jobs/post/shared";
import { cn } from "@/lib/utils";

interface JobSummary {
  id: string;
  title: string;
  suburb: string;
  state: string;
  scheduledStartAt: string;
  scheduledEndAt?: string | null;
}

// "Can you service this request?" → availabilityType understood by the existing apply endpoint.
const CAPABILITY = [
  { v: "YES_EXACT",    l: "Yes exactly as requested" },
  { v: "YES_ADJUSTED", l: "Alternate schedule" },
  { v: "PARTIAL",      l: "Partial services" },
  { v: "BRIDGING",     l: "Temporary bridging" },
  { v: "DISCUSS",      l: "Need clarification" },
  { v: "WAITLIST",     l: "Future referral / waitlist" },
] as const;
const API_AVAILABILITY: Record<string, string> = { BRIDGING: "PARTIAL" };

const CAPACITY_STATUS = ["Immediate capacity", "From a specific date", "Waitlist only", "Temporary cover", "Ongoing intake"];
const LOCATION_COVERAGE = ["Can service requested area", "Travel charges apply", "Need clarification"];
const START_PREREQS = ["Immediate intake", "Intake assessment", "Meet-and-greet", "Service agreement", "Trial visit"];
const EVIDENCE = ["NDIS registration certificate", "Public liability insurance", "SIL home information pack"];
const SERVICE_OPTIONS = ["Personal Care", "Community Access", "Daily Living", "Overnight Support", "Complex Care", "Behaviour Support", "Transport", "Respite", "Psychosocial Support"];
const SKILL_OPTIONS = ["First Aid", "CPR", "Manual Handling", "Hoist", "Transport", "Medication competency", "Overnight Support", "Complex Care", "Behaviour Support", "NDIS screening", "WWCC", "Driver licence"];
const NOMINEE_CONSENT = ["Not yet nominated", "Availability checked; consent pending", "Consent and availability confirmed"];
const TRAVEL_CHARGING = ["Included", "Additional", "Capped", "Discuss"];
const FUNDING_ROUTES = ["Self-managed", "Plan-managed", "NDIA-managed", "Private"];
const INVOICE_ROUTES = ["Participant", "Plan Manager", "Other agreed route"];
const SERVICE_AGREEMENTS = ["Required before start", "Discuss after assessment"];
const NEXT_STEPS = ["Intake call", "Meet-and-greet", "Assessment", "Immediate discussion"];
const DOC_VISIBILITY = ["With this response", "After permitted shortlist", "On request only"];

const DELIVERY = [
  { v: "ORGANISATION_ONLY", l: "Organisation response; worker nominated later" },
  { v: "INTERNAL_WORKER",   l: "Specific internal worker" },
  { v: "SMALL_TEAM",        l: "Small consistent team" },
] as const;

const RATE_APPROACH = [
  { v: "ACCEPT",      l: "Accept displayed terms" },
  { v: "OFFER_OWN",   l: "Quote hourly rate" },
  { v: "QUOTE_AFTER", l: "Quote after assessment" },
  { v: "DISCUSS",     l: "Discuss" },
] as const;

const STEPS = ["Serviceability", "Capability and staffing", "Commercial and intake", "Provider introduction", "Supporting evidence", "Review Provider"];

interface TeamMember { id: string; name: string | null; username?: string | null; status?: string }

const draftKey = (jobId: string) => `shiftify_respond_draft_${jobId}`;

export function ProviderRespondModal({
  job, onClose, onSuccess,
}: { job: JobSummary; onClose: () => void; onSuccess: () => void }) {
  const [step, setStep] = useState(0);
  // Step 1 — serviceability
  const [capability, setCapability] = useState<string>("YES_EXACT");
  const [capacityStatus, setCapacityStatus] = useState(CAPACITY_STATUS[0]);
  const [schedule, setSchedule] = useState("");
  const [locationCoverage, setLocationCoverage] = useState(LOCATION_COVERAGE[0]);
  const [startPrereq, setStartPrereq] = useState(START_PREREQS[0]);
  const [partialTasks, setPartialTasks] = useState("");
  const [clarification, setClarification] = useState("");
  // Step 2 — capability and coverage
  const [svcList, setSvcList] = useState<string[]>([]);
  const [skillList, setSkillList] = useState<string[]>([]);
  const [nomineeConsent, setNomineeConsent] = useState(NOMINEE_CONSENT[0]);
  const [travelCharging, setTravelCharging] = useState(TRAVEL_CHARGING[0]);
  const [fundingRoutes, setFundingRoutes] = useState<string[]>([]);
  const [invoiceRoute, setInvoiceRoute] = useState(INVOICE_ROUTES[0]);
  const [serviceAgreement, setServiceAgreement] = useState(SERVICE_AGREEMENTS[0]);
  const [commNotes, setCommNotes] = useState("");
  const [docVisibility, setDocVisibility] = useState(DOC_VISIBILITY[0]);
  const [attachment, setAttachment] = useState("");
  const [services, setServices] = useState("");
  const [coverage, setCoverage] = useState("");
  const [complexSupports, setComplexSupports] = useState("");
  const [continuity, setContinuity] = useState("");
  // Step 3 — commercial and delivery (nomination: active login workers and verified roster members of this organisation only)
  const [rateApproach, setRateApproach] = useState<string>("ACCEPT");
  const [proposedRate, setProposedRate] = useState("");
  const [delivery, setDelivery] = useState<string>("ORGANISATION_ONLY");
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [nominees, setNominees] = useState<string[]>([]);
  const [alternativeProposal, setAlternativeProposal] = useState("");
  // Step 4 — introduction
  const [who, setWho] = useState("");
  const [suitability, setSuitability] = useState("");
  const [experience, setExperience] = useState("");
  const [backup, setBackup] = useState("");
  const [nextStep, setNextStep] = useState(NEXT_STEPS[0]);
  // Step 5 — evidence
  const [evidence, setEvidence] = useState<string[]>([]);
  // Step 6 — review
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  // A ref, not just state: a fast double click lands before React re-renders the disabled button.
  const inFlight = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [limitBlocked, setLimitBlocked] = useState(false);
  const [allowance, setAllowance] = useState<{ applies: boolean; remaining: number; limit: number } | null>(null);
  const [draftSaved, setDraftSaved] = useState(false);

  useEffect(() => {
    api.get<{ users: TeamMember[] }>("/linking/workers")
      .then(r => setTeam((r.users ?? []).filter(u => !u.status || u.status === "ACTIVE")))
      .catch(() => {});
    Promise.all([
      api.get<{ allowance: { applies: boolean; remaining: number; limit: number } }>("/subscriptions/me/allowance"),
      api.get<{ capacity: unknown | null }>("/provider-org/capacity").catch(() => ({ capacity: null })),
    ])
      .then(([r, cap]) => setAllowance(cap.capacity ? null : r.allowance))
      .catch(() => setAllowance(null));
    // Resume a saved draft for this request.
    try {
      const raw = localStorage.getItem(draftKey(job.id));
      if (raw) {
        const d = JSON.parse(raw) as Record<string, string | string[]>;
        const str = (k: string, set: (v: string) => void) => { if (typeof d[k] === "string") set(d[k] as string); };
        str("capability", setCapability); str("capacityStatus", setCapacityStatus); str("schedule", setSchedule);
        str("locationCoverage", setLocationCoverage); str("startPrereq", setStartPrereq); str("partialTasks", setPartialTasks);
        str("clarification", setClarification); str("services", setServices); str("coverage", setCoverage);
        str("complexSupports", setComplexSupports); str("continuity", setContinuity); str("rateApproach", setRateApproach);
        str("proposedRate", setProposedRate); str("delivery", setDelivery); str("alternativeProposal", setAlternativeProposal);
        str("who", setWho); str("suitability", setSuitability); str("experience", setExperience); str("backup", setBackup); str("nextStep", setNextStep);
        str("nomineeConsent", setNomineeConsent); str("travelCharging", setTravelCharging); str("invoiceRoute", setInvoiceRoute);
        str("serviceAgreement", setServiceAgreement); str("commNotes", setCommNotes); str("docVisibility", setDocVisibility);
        if (Array.isArray(d.svcList)) setSvcList(d.svcList);
        if (Array.isArray(d.skillList)) setSkillList(d.skillList);
        if (Array.isArray(d.fundingRoutes)) setFundingRoutes(d.fundingRoutes);
        if (Array.isArray(d.nominees)) setNominees(d.nominees);
        if (Array.isArray(d.evidence)) setEvidence(d.evidence);
      }
    } catch { /* no draft */ }
  }, [job.id]);

  const needsNominee = delivery === "INTERNAL_WORKER" || delivery === "SMALL_TEAM";
  const rateNum = proposedRate.trim() ? Number(proposedRate) : undefined;

  function toggleNominee(id: string) {
    setNominees(prev => delivery === "INTERNAL_WORKER" ? [id] : prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  }

  function stepError(): string | null {
    if (step === 0) {
      if (!schedule.trim()) return "Enter the confirmed or proposed schedule.";
    }
    if (step === 1) {
      if (svcList.length === 0) return "Select the relevant services.";
      if (!continuity.trim()) return "Describe your continuity and backup approach.";
    }
    if (step === 2) {
      if (rateApproach === "OFFER_OWN" && (rateNum === undefined || !Number.isFinite(rateNum) || rateNum < 0)) return "Enter the hourly rate you are proposing.";
      if (fundingRoutes.length === 0) return "Select the funding routes you support.";
    }
    if (step === 3) {
      if (!who.trim()) return "Enter your organisation introduction.";
      if (!suitability.trim()) return "Explain why you are suitable.";
    }
    return null;
  }

  function next() {
    const e = stepError();
    if (e) { setError(e); return; }
    setError(null);
    setStep(s => s + 1);
  }

  function saveDraft() {
    try {
      localStorage.setItem(draftKey(job.id), JSON.stringify({
        capability, capacityStatus, schedule, locationCoverage, startPrereq, partialTasks, clarification, services, coverage,
        complexSupports, continuity, rateApproach, proposedRate, delivery, alternativeProposal, who, suitability, experience,
        backup, nextStep, nominees, evidence, svcList, skillList, nomineeConsent, travelCharging, fundingRoutes, invoiceRoute, serviceAgreement, commNotes, docVisibility,
      }));
      setDraftSaved(true);
      setError(null);
    } catch { setError("Could not save the draft on this device."); }
  }

  // Fills only empty introduction fields, using the visible request and the choices already made in this form.
  function suggestProposal() {
    const offered = svcList.join(", ").toLowerCase();
    if (!who.trim()) setWho(`We can support "${job.title}" in ${job.suburb}.`);
    if (!suitability.trim()) {
      setSuitability([offered && `We offer ${offered}.`, `${locationCoverage}.`, schedule.trim() && `Proposed schedule: ${schedule.trim()}`].filter(Boolean).join(" "));
    }
  }

  async function submit() {
    if (!confirmed || inFlight.current) return;
    inFlight.current = true;
    setSubmitting(true);
    setError(null);
    setLimitBlocked(false);
    const introduction = [
      who.trim() && `Who we are: ${who.trim()}`,
      suitability.trim() && `Why we are suitable: ${suitability.trim()}`,
      experience.trim() && `Relevant experience: ${experience.trim()}`,
      continuity.trim() && `Continuity and backup: ${continuity.trim()}`,
      nextStep.trim() && `Proposed next step: ${nextStep.trim()}`,
    ].filter(Boolean).join("\n");
    try {
      await api.post(`/jobs/${job.id}/apply`, {
        availabilityType: API_AVAILABILITY[capability] ?? capability,
        rateResponse: rateApproach,
        proposedRate: rateApproach === "OFFER_OWN" ? rateNum : undefined,
        introduction: introduction || undefined,
        applicationData: {
          connectAcknowledgement: true, providerResponse: true, deliveryOption: delivery,
          serviceability: capability,
          capacityStatus, proposedSchedule: schedule.trim(), locationCoverage, startPrerequisites: startPrereq,
          alternativeTime: capability === "YES_ADJUSTED" ? schedule.trim() : undefined,
          partialTasks: capability === "PARTIAL" ? partialTasks.trim() : undefined,
          clarificationQuestion: clarification.trim() || undefined,
          supportingEvidence: evidence,
          documentVisibility: docVisibility,
          stagedAttachment: attachment || undefined,
          serviceCapability: {
            services: svcList.join(", ") || undefined,
            requiredSkills: skillList.length ? skillList : undefined,
            continuity: continuity.trim() || undefined,
            nomineeConsent,
          },
          commercial: { travelCharging, fundingRoutes, invoiceRoute, serviceAgreement, notes: commNotes.trim() || undefined },
          ...(nominees.length ? { nominatedWorkerUserIds: nominees } : {}),
        },
      });
      try { localStorage.removeItem(draftKey(job.id)); } catch { /* ignore */ }
      onSuccess();
    } catch (err: unknown) {
      if (err instanceof ApiError && err.code === "SUBSCRIPTION_LIMIT") setLimitBlocked(true);
      else setError((err as { message?: string })?.message ?? "Could not submit your response.");
      // Only a failed attempt unlocks the form; on success the popup closes, so it stays locked until then.
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  const field = (label: string, node: React.ReactNode, required = false) => (
    <label className="block"><span className="block leading-[21px]">{label}{required && <span className="text-[#c91355]"> *</span>}</span>{node}</label>
  );
  const checks = (label: string, options: readonly string[], value: string[], set: (v: string[]) => void, required = false) => (
    <div className="sm:col-span-2">
      <p className="m-0 text-sm font-semibold leading-[21px]">{label}{required && <span className="text-[#c91355]"> *</span>}</p>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        {options.map(o => (
          <label key={o} className="flex cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" checked={value.includes(o)} onChange={() => set(value.includes(o) ? value.filter(x => x !== o) : [...value, o])} />{o}
          </label>
        ))}
      </div>
    </div>
  );
  const select = (value: string, set: (v: string) => void, options: readonly string[]) => (
    <select value={value} onChange={e => set(e.target.value)}>{options.map(o => <option key={o}>{o}</option>)}</select>
  );
  const text = (label: string, value: string, set: (v: string) => void, rows = 3) => (
    field(label, <textarea rows={rows} maxLength={400} value={value} onChange={e => set(e.target.value)} />)
  );

  const nomineeLabel = team.filter(t => nominees.includes(t.id)).map(t => t.name || t.username).join(", ") || "Not yet nominated";
  const reviewSections: [string, [string, string][]][] = [
    ["Serviceability", [
      ["Can you service this request?", CAPABILITY.find(c => c.v === capability)?.l ?? ""], ["Capacity status", capacityStatus],
      ["Confirmed / proposed schedule", schedule.trim()], ["Location coverage", locationCoverage], ["Start prerequisites", startPrereq],
    ]],
    ["Capability and staffing", [
      ["Relevant services", svcList.join(", ")], ["Required skills and checks", skillList.join(", ")], ["Delivery arrangement", DELIVERY.find(d => d.v === delivery)?.l ?? ""],
      ["Nominated worker / team", nomineeLabel], ["Continuity and backup approach", continuity.trim()], ["Nominated worker consent / availability", nomineeConsent],
    ]],
    ["Commercial and intake", [
      ["Rate proposal", RATE_APPROACH.find(r => r.v === rateApproach)?.l ?? ""], ["Proposed rate AUD", proposedRate], ["Travel charging", travelCharging],
      ["Funding routes supported", fundingRoutes.join(", ")], ["Invoice route", invoiceRoute], ["Service agreement", serviceAgreement], ["Commercial / intake notes", commNotes.trim()],
    ]],
    ["Provider introduction", [
      ["Organisation introduction", who.trim()], ["Why you are suitable", suitability.trim()], ["Proposed next step", nextStep], ["Questions to clarify", clarification.trim()],
    ]],
    ["Supporting evidence", [["Approved organisation documents", evidence.join(", ")], ["Document visibility", docVisibility]]],
  ];
  const nomineeNames = team.filter(t => nominees.includes(t.id)).map(t => t.name || t.username).join(", ");
  const lastStep = STEPS.length - 1;

  return (
    <ModalShell title="Respond as Provider" onClose={() => { if (!inFlight.current) onClose(); }}>
      <ol className="pd-steps pd-steps-dots">
        {STEPS.map((s, i) => <li key={s} className={cn("pd-step", step === i && "active", step > i && "done")} title={s} aria-label={`Step ${i + 1}: ${s}`} aria-current={step === i ? "step" : undefined}>{i + 1}</li>)}
      </ol>
      <div className="pd-modal-body" aria-busy={submitting} style={submitting ? { opacity: 0.55, filter: "blur(1px)", pointerEvents: "none" } : undefined}>
        {error && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        {draftSaved && !error && <div className="pd-notice mb-4">Draft saved on this device. It reopens here the next time you respond to this request.</div>}
        {limitBlocked && <ShiftPassPrompt onPurchased={() => { setLimitBlocked(false); void submit(); }} onDismiss={() => setLimitBlocked(false)} />}

        {step === 0 && (
          <div>
            <div className="pd-form-title"><h3>Serviceability</h3><p className="pd-muted m-0 mt-1 text-sm">Explain exactly what your organisation can offer.</p></div>
            <div className="pd-fgrid grid grid-cols-1 sm:grid-cols-2">
              {field("Can you service this request?", <select value={capability} onChange={e => setCapability(e.target.value)}>{CAPABILITY.map(o => <option key={o.v} value={o.v}>{o.l}</option>)}</select>, true)}
              {field("Capacity status", select(capacityStatus, setCapacityStatus, CAPACITY_STATUS), true)}
              <div className="sm:col-span-2">{field("Confirmed / proposed schedule", <textarea rows={3} maxLength={300} value={schedule} onChange={e => setSchedule(e.target.value)} />, true)}</div>
              {field("Location coverage", select(locationCoverage, setLocationCoverage, LOCATION_COVERAGE))}
              {field("Start prerequisites", select(startPrereq, setStartPrereq, START_PREREQS))}
            </div>
          </div>
        )}

        {step === 1 && (
          <div>
            <div className="pd-form-title"><h3>Capability and staffing</h3><p className="pd-muted m-0 mt-1 text-sm">Responses are submitted under the Provider identity.</p></div>
            <div className="pd-fgrid grid grid-cols-1 sm:grid-cols-2">
              {checks("Relevant services", SERVICE_OPTIONS, svcList, setSvcList, true)}
              {checks("Required skills and checks", SKILL_OPTIONS, skillList, setSkillList)}
              {field("Delivery arrangement", <select value={delivery} onChange={e => { setDelivery(e.target.value); setNominees([]); }}>{DELIVERY.map(o => <option key={o.v} value={o.v}>{o.l}</option>)}</select>, true)}
              {field("Nominated worker / team", <select value={nominees[0] ?? ""} onChange={e => setNominees(e.target.value ? [e.target.value] : [])}>
                <option value="">Not yet nominated</option>
                {team.map(m => <option key={m.id} value={m.id}>{m.name || m.username}</option>)}
              </select>)}
              <div className="sm:col-span-2">{field("Continuity and backup approach", <textarea rows={3} maxLength={400} value={continuity} onChange={e => setContinuity(e.target.value)} />, true)}</div>
              {field("Nominated worker consent / availability", select(nomineeConsent, setNomineeConsent, NOMINEE_CONSENT))}
            </div>
          </div>
        )}

        {step === 2 && (
          <div>
            <div className="pd-form-title"><h3>Commercial and intake</h3><p className="pd-muted m-0 mt-1 text-sm">Make rates and funding compatibility transparent.</p></div>
            <div className="pd-fgrid grid grid-cols-1 sm:grid-cols-2">
              {field("Rate proposal", <select value={rateApproach} onChange={e => setRateApproach(e.target.value)}>{RATE_APPROACH.map(o => <option key={o.v} value={o.v}>{o.l}</option>)}</select>)}
              {field("Proposed rate AUD", <input type="number" min={0} step="0.01" value={proposedRate} onChange={e => setProposedRate(e.target.value)} />)}
              {field("Travel charging", select(travelCharging, setTravelCharging, TRAVEL_CHARGING))}
              {checks("Funding routes supported", FUNDING_ROUTES, fundingRoutes, setFundingRoutes, true)}
              {field("Invoice route", select(invoiceRoute, setInvoiceRoute, INVOICE_ROUTES))}
              {field("Service agreement", select(serviceAgreement, setServiceAgreement, SERVICE_AGREEMENTS))}
              <div className="sm:col-span-2">{field("Commercial / intake notes", <textarea rows={3} maxLength={400} value={commNotes} onChange={e => setCommNotes(e.target.value)} />)}</div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div>
            <div className="pd-form-title"><h3>Provider introduction</h3><p className="pd-muted m-0 mt-1 text-sm">Explain fit and your proposed next step.</p></div>
            <div className="pd-fgrid grid grid-cols-1 sm:grid-cols-2">
              <div className="sm:col-span-2">{field("Organisation introduction", <textarea rows={3} maxLength={400} value={who} onChange={e => setWho(e.target.value)} />, true)}</div>
              <div className="sm:col-span-2">{field("Why you are suitable", <textarea rows={3} maxLength={400} value={suitability} onChange={e => setSuitability(e.target.value)} />, true)}</div>
              {field("Proposed next step", select(nextStep, setNextStep, NEXT_STEPS))}
              <div className="sm:col-span-2">{field("Questions to clarify", <textarea rows={3} maxLength={400} value={clarification} onChange={e => setClarification(e.target.value)} />)}</div>
            </div>
            <button type="button" className="pd-btn pd-btn-sm mt-4" onClick={suggestProposal}>Suggest proposal from this request</button>
            <p className="pd-note">Suggestion based only on the visible request. Review before submitting.</p>
          </div>
        )}

        {step === 4 && (
          <div>
            <div className="pd-form-title"><h3>Supporting evidence</h3><p className="pd-muted m-0 mt-1 text-sm">Select approved summaries or stage an attachment.</p></div>
            <div className="pd-fgrid grid grid-cols-1 sm:grid-cols-2">
              {checks("Approved organisation documents", EVIDENCE, evidence, setEvidence)}
              <div className="sm:col-span-2">{field("Optional quote / capability document", <input type="file" onChange={e => setAttachment(e.target.files?.[0]?.name ?? "")} />)}</div>
              {field("Document visibility", select(docVisibility, setDocVisibility, DOC_VISIBILITY))}
            </div>
          </div>
        )}

        {step === 5 && (
          <div>
            <div className="pd-form-title"><h3>Review Provider response</h3><p className="pd-muted m-0 mt-1 text-sm">A Provider-initiated response uses one action or the active plan.</p></div>
            <div className="mb-6 flex items-start gap-2.5 rounded-lg border p-4 text-sm font-bold" style={{ background: "#fff5f9", color: "#9d2250", borderColor: "#f4d5e2" }}>
              {allowance?.applies ? "Uses one once-only Provider Action when submitted" : "Included in your plan"}
            </div>
            {reviewSections.map(([heading, rows]) => (
              <div key={heading} className="mb-6">
                <h3 className="m-0 mb-2 text-base font-semibold text-slate-900">{heading}</h3>
                {rows.filter(([, v]) => v).map(([k, v]) => <div key={k} className="pd-review-row"><span>{k}</span><span>{v}</span></div>)}
              </div>
            ))}
            <div className="pd-info-banner">Public preview excludes exact addresses, private care notes, escalation contacts and internal Provider notes. Evidence visibility follows the selected audience.</div>
            <p className="pd-notice mt-4">The poster will see this as an <strong>organisation response</strong> from your Provider business, even when a worker is nominated.</p>
            <label className="flex cursor-pointer items-start gap-3 text-sm">
              <input type="checkbox" className="mt-1" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />
              <span>I have reviewed this request, my organisation can meet the stated requirements, and I agree to share our profile and permitted contact details.</span>
            </label>
            <p className="pd-note">
              {allowance?.applies
                ? `Submitting uses one Provider Action (${allowance.remaining} of ${allowance.limit} remaining). Responding to a direct invitation or enquiry does not use an action.`
                : "Submitting is included in your plan. Responding to a direct invitation or enquiry never uses an action."}
            </p>
          </div>
        )}
      </div>

      <div className="pd-modal-foot">
        <div className="pd-buttons">
          <button type="button" className="pd-btn pd-btn-sm" onClick={saveDraft} disabled={submitting}>Save draft</button>
          {step > 0 && <button type="button" className="pd-btn pd-btn-sm" onClick={() => { setError(null); setStep(s => s - 1); }} disabled={submitting}>Back</button>}
        </div>
        <div className="pd-buttons">
          <span className="pd-muted text-xs">{step + 1} of {STEPS.length}</span>
          {step < lastStep ? (
            <button type="button" className="pd-btn pd-btn-primary" onClick={next}>Continue</button>
          ) : (
            <button type="button" className="pd-btn pd-btn-primary" onClick={submit} disabled={!confirmed || submitting}>{submitting ? "Submitting…" : "Respond as Provider"}</button>
          )}
        </div>
      </div>
    </ModalShell>
  );
}
