"use client";

import { useEffect, useState } from "react";
import { api, http, ApiError } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { WizardForm, WizardReview, opts, type StepDef, type Values } from "@/components/provider/listing-wizard/WizardForm";
import { FUNDING_ROUTES } from "@/components/provider/housingOptions";
import { PROVIDER_EXTRAS } from "@/lib/feature-flags";

// "List a housing vacancy" (approved Provider demo): seven steps — Vacancy type, Property and privacy, Vacancy and household,
// Support and suitability, Funding and enquiries, Listing package, Review. Same listing API as before; the extra details live in housingDetails.

const CATEGORY = [
  { v: "SIL", l: "SIL" }, { v: "SDA", l: "SDA" }, { v: "SIL_SDA", l: "SIL + SDA" }, { v: "RESPITE", l: "Respite" },
  { v: "MEDIUM_TERM", l: "MTA" }, { v: "SHORT_TERM", l: "STA" }, { v: "SUPPORTED_HOUSING", l: "Supported housing" }, { v: "OTHER", l: "ILO or other Home and Living" },
];
const AVAILABILITY = [
  { v: "AVAILABLE_NOW", l: "Available now" }, { v: "AVAILABLE_SOON", l: "From specific date" },
  { v: "FUTURE", l: "Future vacancy" }, { v: "EXPRESSION_OF_INTEREST", l: "Expression of interest" },
];
const PROPERTY_TYPES = opts(["House", "Apartment", "Villa", "Unit", "Shared house", "Specialist dwelling"]);
const FEATURES = opts(["Step-free access", "Accessible bathroom", "Wheelchair access", "Private ensuite", "Lift access", "Assistive technology", "Parking", "Near transport"]);
const PHOTO_VISIBILITY = opts(["Public approved photos", "Limited public photos", "After permitted enquiry"]);
const DURATION = opts(["Long-term", "Short-term", "Medium-term", "Respite"]);
const SUPPORT = opts(["Shared 24-hour rostered support", "Active overnight", "Sleepover support", "Drop-in support", "Individual support", "Support arranged separately"]);
const CONTINUITY = opts(["Small consistent team", "Dedicated team", "Rotating roster"]);
const CAPABILITIES = opts(["First Aid", "CPR", "Manual Handling", "Hoist", "Transport", "Medication competency", "Overnight Support", "Complex Care", "Behaviour Support", "NDIS screening", "WWCC", "Driver licence"]);
const ENQUIRY = opts(["Referral review", "Inspection", "Compatibility meeting", "Trial stay", "Enquiry first"]);
const ADDRESS_VISIBILITY = opts(["Suburb only", "Approximate region"]);
const TIERS = [{ v: "STANDARD", l: "Standard — $199" }, { v: "FEATURED", l: "Featured — $399" }];
const QUEUE_ACK = [{ v: "ACK", l: "I understand Featured position is disclosed before payment" }];

const PHOTO_LIMIT = PROVIDER_EXTRAS.multiplePropertyPhotos ? 6 : 1;

// The demo asks for "Public suburb / state / postcode" in one box; the API stores the three parts.
function splitLocation(text: unknown) {
  let rest = typeof text === "string" ? text.trim() : "";
  const postcode = rest.match(/[\s,]+(\d{4})$/)?.[1] ?? "";
  if (postcode) rest = rest.slice(0, -postcode.length).replace(/[\s,]+$/, "");
  const found = rest.match(/[\s,]+(NSW|VIC|QLD|WA|SA|TAS|ACT|NT)$/i);
  if (found) rest = rest.slice(0, -found[0].length);
  return { suburb: rest.replace(/[\s,]+$/, ""), state: found ? found[1].toUpperCase() : "", postcode };
}

const clean = <T extends Record<string, unknown>>(o: T): Partial<T> =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => !(v === "" || v === undefined || v === null || (typeof v === "number" && Number.isNaN(v)) || (Array.isArray(v) && v.length === 0)))) as Partial<T>;

function toPayload(v: Values) {
  return clean({
    vacancyCategory: v.vacancyCategory, title: v.title, branchId: v.branchId || undefined, ownerUserId: v.ownerUserId || undefined, urgency: v.urgency,
    propertyType: v.propertyType, ...splitLocation(v.location),
    vacancyCount: typeof v.vacancyCount === "number" ? v.vacancyCount : undefined, supportModel: v.support, description: v.description,
    suitableFor: v.suitableFor, fundingRoutes: v.fundingRoutes,
    housingDetails: clean({
      dwellingCategory: v.sda, accessibilityFeatures: v.features, vacancyDate: v.start, roomHousehold: v.household, compatibility: v.fit,
      costs: v.costs, inspectionProcess: v.intake, photoUrls: v.photos, privateAddress: v.privateAddress,
      bedrooms: typeof v.bedrooms === "number" ? v.bedrooms : undefined, bathrooms: typeof v.bathrooms === "number" ? v.bathrooms : undefined,
      photoVisibility: v.photoVisibility, placementDuration: v.duration, staffContinuity: v.model, relevantCapabilities: v.capabilities,
      assessment: v.assessment, addressVisibility: v.visibility, internalNotes: v.privateNotes, packageTier: v.tier,
    }),
  });
}

function fromListing(l: Record<string, any>): Values {
  const d = (l.housingDetails ?? {}) as Record<string, any>;
  return {
    vacancyCategory: l.vacancyCategory, title: l.title, branchId: l.branchId ?? "", ownerUserId: l.ownerUserId ?? "", urgency: l.urgency ?? "",
    propertyType: l.propertyType ?? "", location: [l.suburb, l.state, l.postcode].filter(Boolean).join(" "), privateAddress: d.privateAddress ?? "",
    bedrooms: d.bedrooms ?? "", bathrooms: d.bathrooms ?? "", features: d.accessibilityFeatures ?? [], sda: d.dwellingCategory ?? "", photos: d.photoUrls ?? [],
    photoVisibility: d.photoVisibility ?? "", vacancyCount: l.vacancyCount ?? "", start: d.vacancyDate ?? "", duration: d.placementDuration ?? "",
    household: d.roomHousehold ?? "", description: l.description ?? "", support: l.supportModel ?? "", model: d.staffContinuity ?? "",
    capabilities: d.relevantCapabilities ?? [], suitableFor: l.suitableFor ?? [], fit: d.compatibility ?? "", assessment: d.assessment ?? "",
    fundingRoutes: l.fundingRoutes ?? [], costs: d.costs ?? "", intake: d.inspectionProcess ?? "", visibility: d.addressVisibility ?? "", privateNotes: d.internalNotes ?? "",
    tier: d.packageTier ?? "STANDARD", ack: "",
  };
}

export function HousingVacancyWizard({ listing, onClose, onDone }: { listing?: Record<string, any> | null; onClose: () => void; onDone: (message: string) => void }) {
  const { user } = useAuth();
  const editing = !!listing;
  const [values, setValues] = useState<Values>(() => (listing ? fromListing(listing) : { tier: "STANDARD", features: [], fundingRoutes: [], suitableFor: [], capabilities: [], photos: [] }));
  const [branches, setBranches] = useState<{ id: string; name: string }[]>([]);
  const [owners, setOwners] = useState<{ id: string; name: string }[]>([]);
  const [registered, setRegistered] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(editing);
  // The Backend decides whether SIL/SDA publishing needs a registration (off by default).
  const [blockOn, setBlockOn] = useState(false);

  useEffect(() => {
    Promise.all([
      api.get<{ branches: { id: string; name: string; isActive?: boolean }[] }>("/provider-org/branches").catch(() => ({ branches: [] })),
      api.get<{ administrators: { user: { id: string; name: string } }[] }>("/provider-org/administrators").catch(() => ({ administrators: [] })),
    ]).then(([b, a]) => {
      const bl = (b.branches ?? []).filter((x) => x.isActive !== false);
      setBranches(bl);
      setOwners((a.administrators ?? []).map((x) => ({ id: x.user.id, name: x.user.name })));
      setValues((cur) => ({ ...cur, branchId: cur.branchId || bl[0]?.id || "", ownerUserId: cur.ownerUserId || (editing ? "" : user?.id ?? "") }));
    });
    api.get<{ sdaRegistrationBlock?: boolean }>("/provider/listings?category=HOUSING")
      .then((r) => setBlockOn(!!r.sdaRegistrationBlock)).catch(() => setBlockOn(false));
    api.get<{ user: { providerProfile?: { ndisRegistered?: boolean } | null } }>("/users/me")
      .then((r) => setRegistered(!!r.user?.providerProfile?.ndisRegistered)).catch(() => setRegistered(null));
  }, []);

  const restricted = values.vacancyCategory === "SIL" || values.vacancyCategory === "SDA";
  const blocked = blockOn && restricted && registered === false;
  const ownerOpts = [...(user ? [{ v: user.id, l: `${user.name} (Owner)` }] : []), ...owners.map((o) => ({ v: o.id, l: o.name }))];

  const steps: StepDef[] = [
    { title: "Vacancy type", intro: "One package covers one property or placement listing for 30 days.", fields: [
      { key: "title", label: "Vacancy title", type: "text", required: true, placeholder: "e.g. SIL vacancy in Liverpool" },
      // "ILO or other" is not in the demo; it stays selectable only on a vacancy already saved with it.
      { key: "vacancyCategory", label: "Vacancy category", type: "select", options: CATEGORY.filter((c) => c.v !== "OTHER" || listing?.vacancyCategory === "OTHER"), required: true },
      { key: "branchId", label: "Branch", type: "select", options: branches.map((b) => ({ v: b.id, l: b.name })), required: branches.length > 0 },
      { key: "ownerUserId", label: "Enquiry owner", type: "select", options: ownerOpts, required: true },
      { key: "urgency", label: "Availability", type: "select", options: AVAILABILITY },
    ] },
    { title: "Property and privacy", intro: "Keep resident identities and exact address out of the public listing.", fields: [
      { key: "propertyType", label: "Property type", type: "select", options: PROPERTY_TYPES, required: true },
      { key: "location", label: "Public suburb / state / postcode", type: "text", required: true, placeholder: "e.g. Liverpool NSW 2170" },
      { key: "privateAddress", label: "Private exact address", type: "text", required: true, hint: "Never shown publicly." },
      { key: "bedrooms", label: "Bedrooms", type: "number", required: true },
      { key: "bathrooms", label: "Bathrooms", type: "number", required: true },
      { key: "features", label: "Accessibility and property features", type: "checks", options: FEATURES },
      { key: "sda", label: "SDA category / verified evidence reference", type: "text" },
      { key: "photos", label: PHOTO_LIMIT > 1 ? `Property photos (up to ${PHOTO_LIMIT}, JPG/PNG/WebP, 5 MB each)` : "Property photo (JPG/PNG/WebP, up to 5 MB)", type: "photos", max: PHOTO_LIMIT, hint: "Do not include participants or identifying details in photos." },
      { key: "photoVisibility", label: "Photo visibility", type: "select", options: PHOTO_VISIBILITY },
    ] },
    { title: "Vacancy and household", intro: "Use non-identifying compatibility information.", quick: { from: "start" }, fields: [
      { key: "vacancyCount", label: "Vacancies available", type: "number", required: true },
      { key: "start", label: "Vacancy available from", type: "date", required: true },
      { key: "duration", label: "Placement duration", type: "select", options: DURATION },
      { key: "household", label: "Household / environment summary", type: "textarea", required: true },
      { key: "description", label: "Vacancy description", type: "textarea", required: true, placeholder: "Describe what is available, the living arrangement and who it suits." },
    ] },
    { title: "Support and suitability", intro: "Dwelling and support arrangements remain distinct.", fields: [
      { key: "support", label: "Support model", type: "select", options: SUPPORT, required: true },
      { key: "capabilities", label: "Relevant capabilities", type: "checks", options: CAPABILITIES },
      { key: "fit", label: "Compatibility and suitability", type: "textarea", required: true },
      { key: "assessment", label: "Assessment / prerequisites", type: "textarea", required: true },
      { key: "model", label: "Staff continuity", type: "select", options: CONTINUITY, more: true },
    ] },
    { title: "Funding and enquiries", intro: "Separate accommodation contributions from support service charges.", fields: [
      { key: "fundingRoutes", label: "Funding pathway", type: "checks", options: FUNDING_ROUTES, required: true },
      { key: "costs", label: "Rent / board / contribution information", type: "textarea", required: true },
      { key: "visibility", label: "Public address visibility", type: "select", options: ADDRESS_VISIBILITY },
      { key: "privateNotes", label: "Internal property / intake notes", type: "textarea", more: true },
      { key: "intake", label: "Enquiry process", type: "select", options: ENQUIRY, more: true },
    ] },
    { title: "Listing package", intro: "Featured placement follows purchase order in the same area and category.", fields: [
      { key: "tier", label: "30-day package", type: "select", options: TIERS, required: true },
      { key: "ack", label: "Queue disclosure", type: "select", options: QUEUE_ACK, required: true },
    ] },
    { title: "Review vacancy", intro: "Eligibility review and payment are required before publication.", fields: [], review: true },
  ];

  async function addPhoto(file: File | undefined) {
    if (!file) return;
    const photos: string[] = values.photos ?? [];
    if (photos.length >= PHOTO_LIMIT) { setError(PHOTO_LIMIT > 1 ? `You can add up to ${PHOTO_LIMIT} photos.` : "Remove the current photo before adding another."); return; }
    setUploading(true); setError(null);
    try {
      const fd = new FormData(); fd.append("photo", file);
      const res = await http.post<{ data: { url: string } }>("/upload/listing-photo", fd, { headers: { "Content-Type": "multipart/form-data" } });
      setValues((c) => ({ ...c, photos: [...(c.photos ?? []), res.data.data.url] }));
    } catch (e) { setError(e instanceof Error ? e.message : "Could not upload that photo."); }
    finally { setUploading(false); }
  }

  const fail = (e: unknown, fallback: string) => setError(e instanceof ApiError || e instanceof Error ? e.message : fallback);

  async function save(asDraft: boolean) {
    const location = splitLocation(values.location);
    if (!values.vacancyCategory || !values.title || location.suburb.length < 2 || !values.description) {
      setError("A draft needs a vacancy category, title, suburb and description."); return;
    }
    setBusy(true); setError(null);
    try {
      const payload = toPayload(values);
      if (editing) {
        // State and postcode are sent even when empty, so removing them from the location box clears them.
        await api.patch(`/provider/listings/${listing!.id}`, { ...payload, state: location.state, postcode: location.postcode });
        onDone(listing!.status === "DRAFT" ? "Draft changes saved." : "Vacancy updated.");
        return;
      }
      const res = await api.post<{ listing?: { id: string } } & { id?: string }>("/provider/listings", { ...payload, listingCategory: "HOUSING", acknowledgement: true, ...(asDraft ? { saveAsDraft: true } : {}) });
      const id = res.listing?.id ?? res.id;
      if (!asDraft && values.tier === "FEATURED" && id) {
        try { await api.post(`/provider/listings/${id}/featured`, {}); } catch { /* published as Standard; Featured can be added from the vacancy */ }
      }
      onDone(asDraft ? "Draft saved." : "Vacancy published for 30 days.");
    } catch (e) { fail(e, asDraft ? "Could not save the draft." : "Could not publish the vacancy."); }
    finally { setBusy(false); }
  }

  const shownSteps = editing ? steps.filter((s) => s.title !== "Listing package") : steps;

  return (
    <WizardForm
      title={editing ? "Edit housing vacancy" : "List a housing vacancy"}
      subtitle={editing ? "Edit existing record" : undefined}
      steps={shownSteps}
      values={values} setValues={setValues} onClose={onClose} busy={busy} error={error}
      onUploadPhoto={addPhoto} uploading={uploading}
      onSaveDraft={editing && listing!.status !== "DRAFT" ? undefined : () => void save(true)}
      submitLabel={editing ? "Save changes" : blocked ? "Registration required" : "Confirm and pay $199.00"}
      canSubmit={confirmed && !blocked}
      onSubmit={() => void save(false)}
      extra={blocked ? <div className="pd-notice mb-4">SIL and SDA listings can only be published by a Provider with a verified NDIS registration covering these supports. Save this as a draft now and publish it once your registration is verified.</div> : null}
      renderReview={() => (
        <div>
          <p className="m-0 mb-4"><span className="pd-badge pd-badge-purple">{values.tier === "FEATURED" ? "$399" : "$199"} · 30 days</span></p>
          <WizardReview steps={shownSteps} values={values} />
          <p className="pd-notice mt-4">Public preview excludes exact addresses, private care notes, escalation contacts and internal Provider notes. Evidence visibility follows the selected audience.</p>
          <p className="pd-note">Promotion does not imply SDA enrolment, NDIS registration or participant eligibility. Listing packages are non-refundable once published.</p>
          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-[#e4e6ed] px-4 py-3 text-sm">
            <input type="checkbox" className="mt-1" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
            <span>I confirm these details are accurate, I have appropriate authority and consent, and I will update capacity or shift status when it changes.</span>
          </label>
        </div>
      )}
    />
  );
}
