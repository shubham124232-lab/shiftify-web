"use client";

// Read-only "All details" panel for a role's own profile page: every saved field of the account and of the active
// role's profile, grouped by topic. Editing stays in each page's existing form; this panel only shows what is stored.
// Internal fields (ids, profile step, timestamps, permission flags, coordinates) are left out on purpose.

import { useEffect, useState, type ReactNode } from "react";
import { api } from "@/lib/api";

type Rec = Record<string, unknown>;
type Kind = "money" | "km" | "hours" | "link";
// A field is its key (label made from the key) or [key, label, kind?].
type FieldSpec = string | [string, string, Kind?];
type Section = [string, FieldSpec[]];
export type DetailsRole = "PROVIDER" | "SUPPORT_WORKER" | "COORDINATOR" | "PARTICIPANT" | "PLAN_MANAGER";

const PROFILE_KEY: Record<DetailsRole, string> = {
  PROVIDER: "providerProfile", SUPPORT_WORKER: "workerProfile", COORDINATOR: "coordinatorProfile",
  PARTICIPANT: "participantProfile", PLAN_MANAGER: "planManagerProfile",
};

const ACCOUNT: Section = ["Account", [
  "name", "email", "phone", ["emailVerified", "Email confirmed"], ["phoneVerified", "Phone confirmed"], "accountType",
  ["status", "Account status"], ["defaultSuburb", "Suburb"], ["defaultState", "State"], ["defaultPostcode", "Postcode"],
  ["addresses", "Saved addresses"], ["avatarUrl", "Profile photo", "link"], "referralCode", ["createdAt", "Member since"],
]];

const AGREEMENTS = ["termsAccepted", ["ndisCodeAccepted", "NDIS Code of Conduct accepted"], "privacyPolicyAccepted"] as FieldSpec[];

const SECTIONS: Record<DetailsRole, Section[]> = {
  PROVIDER: [
    ["Business", [["businessName", "Trading name"], "legalEntityName", ["abn", "ABN"], ["abnConfirmed", "ABN confirmed"], "businessStructure",
      ["gstRegistered", "GST registered"], "yearsInOperation", "businessAddress", ["websiteUrl", "Website", "link"], "socialLinks", ["logoUrl", "Logo", "link"]]],
    ["Contacts", ["primaryContactName", "primaryContactRole", "primaryContactPhone", "primaryContactEmail", "secondaryContactName",
      "secondaryContactRole", "secondaryContactPhone", "secondaryContactEmail", "accountsContactName", "accountsContactEmail",
      ["displayPublicPhone", "Show phone publicly"]]],
    ["NDIS registration (entered by you)", ["ndisRegistered", "ndisProviderNumber", "ndisAuditStatus", "registeredSupports",
      "registrationExpiryDate", ["registrationDeclaredAt", "Registration declared on"]]],
    ["Insurance (entered by you)", ["publicLiabilityPolicyNumber", "publicLiabilityCoverageAmount", "publicLiabilityExpiryDate",
      "professionalIndemnityPolicyNumber", "professionalIndemnityExpiryDate", ["workersCompPolicyNumber", "Workers' compensation policy number"],
      ["workersCompExpiryDate", "Workers' compensation expiry date"]]],
    ["Services and coverage", ["coreServices", "serviceLineDetails", "serviceMode", "serviceAreas", "stateCoverage", "multipleLocations",
      "languages", "accessibilityCapabilities", "culturalCapabilities"]],
    ["SIL and SDA", [["offersSil", "Offers SIL"], ["silType", "SIL type"], ["silSupportLevel", "SIL support level"],
      ["silCurrentVacancies", "SIL vacancies now"], ["silDetails", "SIL details"], ["offersSda", "Offers SDA"],
      ["sdaDesignCategory", "SDA design category"], ["sdaVacancyCount", "SDA vacancies"], ["sdaLocations", "SDA locations"], ["sdaDetails", "SDA details"]]],
    ["Workforce", ["workforceSize", "staffCapability", "workforceHiringType", "abilityToFillUrgentShifts", "currentCapacityStatus",
      "abilityToPostLiveAvailability", "continuityModel"]],
    ["Participants and enquiries", ["participantTypes", "participantComplexityAccepted", "fundingAccepted", "intakeProcess",
      "enquiryPreference", ["directEnquiryAudience", "Who can enquire"], "seekingPlanManager"]],
    ["Pricing and billing", ["pricingModel", "billingMethod", "travelCharges", "cancellationPolicy"]],
    ["Listing and activity", [["isPubliclyListed", "Public listing"], "averageRating", "totalRatings", ["totalCompleted", "Completed bookings"],
      ["totalCancelledByWorker", "Cancelled by you"], ["totalCancelledByClient", "Cancelled by the other side"],
      ["introductoryActionsUsed", "Free actions used"], ["smsShiftOptIn", "SMS shift alerts"], ["smsShiftOptInAt", "SMS alerts turned on"]]],
    ["Agreements", [["complianceDeclaration", "Compliance declaration"], ...AGREEMENTS, "serviceAgreementAccepted", "platformRulesAccepted"]],
  ],
  SUPPORT_WORKER: [
    ["Personal", [["dob", "Date of birth"], "gender", "suburb", "postcode", "state", "languagesSpoken", "rightToWork", "visaType", "visaExpiry"]],
    ["Introduction", ["listingHeadline", ["introSummary", "About me"], "bio", ["preferences", "Other preferences"], "approachTags", "interests",
      "experienceLevel", ["experienceYearsBucket", "Years of experience"]]],
    ["Services and skills", ["servicesOffered", ["subServices", "Tasks and competencies"], "highIntensitySkills", "disabilityExperience",
      "ageGroupsSupported", "settingsExperience", "communicationSupportSkills", "preferredParticipantType",
      ["genderPreference", "Participant gender preference"]]],
    ["Checks and training (entered by you)", [["ndisScreeningNumber", "NDIS screening number"], ["ndisScreeningExpiry", "NDIS screening expiry"],
      "policeCheckIssueDate", "policeCheckExpiry", ["wwccNumber", "WWCC number"], ["wwccExpiry", "WWCC expiry"], ["firstAidCertType", "First aid certificate"],
      "firstAidExpiry", ["cprExpiry", "CPR expiry"], "driversLicenceType", "driversLicenceExpiry", "infectionControlCompleted", "manualHandlingCompleted"]],
    ["Work and business", [["workType", "Work arrangement"], ["abn", "ABN"], ["gstRegistered", "GST registered"], "employmentDetails",
      "publicLiabilityInsurance", "publicLiabilityPolicyNumber", "publicLiabilityExpiry", "personalAccidentInsurance",
      "personalAccidentPolicyNumber", "personalAccidentExpiry"]],
    ["Transport and travel", [["travelRadiusKm", "Travel radius", "km"], "travelMode", ["hasVehicle", "Has a vehicle"], "canTransportParticipants",
      "vehicleDetails", ["insuranceValid", "Vehicle insurance valid"], "childRestraintAvailable", "wheelchairAccessibleVehicle", "serviceAreas"]],
    ["Rates", [["hourlyRate", "Hourly rate", "money"], "hourlyRateType", "weekendNightRates", "detailedRates", "travelCharges",
      ["minimumShiftHours", "Minimum shift", "hours"]]],
    ["Availability", ["availabilityType", ["availability", "Weekly availability"], "emergencyAvailability", "acceptsSleepoverShifts",
      "acceptsActiveOvernightShifts", ["maxWeeklyHours", "Max weekly hours", "hours"], "maxConcurrentJobs", "currentCapacityStatus",
      ["isAvailableNow", "Available now"], ["availableNowUntil", "Available now until"], ["meetAndGreetPreference", "Meet & greet preference"]]],
    ["Preferences and boundaries", ["workPreferences", "supportBoundaries"]],
    ["Visibility", [["isPubliclyListed", "Public listing"], "visibleTo", "nameDisplayMode", "rateDisplayMode", "contactPreference",
      "locationDisplay", "documentsVisibleToParticipants"]],
    ["References and activity", ["references", "rating", "totalReviews", ["totalCompleted", "Completed shifts"], ["totalCancelledByWorker", "Cancelled by you"],
      ["totalCancelledByClient", "Cancelled by the other side"], ["introductoryActionsUsed", "Free actions used"],
      ["smsShiftOptIn", "SMS shift alerts"], "seekingPlanManager"]],
    ["Agreements", [...AGREEMENTS, ["declarationStatement", "Declaration accepted"]]],
  ],
  COORDINATOR: [
    ["Role and organisation", ["roleType", "organisationName", "organisationRole", ["abn", "ABN"], "ndisRegistered", "ndisProviderNumber",
      "yearsExperience", ["orgInviteCode", "Organisation invite code"], ["joinedViaInviteCode", "Joined with invite code"], "preferredContactMethod",
      "gender", "languages", ["profilePhoto", "Profile photo", "link"], "bio"]],
    ["Qualifications and checks (entered by you)", ["qualifications", "policeCheckExpiry", ["wwccNumber", "WWCC number"], ["wwccExpiry", "WWCC expiry"],
      ["ndisScreeningNumber", "NDIS screening number"], ["ndisScreeningExpiry", "NDIS screening expiry"]]],
    ["Insurance (entered by you)", ["professionalIndemnityProviderName", "professionalIndemnityPolicyNumber", "professionalIndemnityExpiry",
      "publicLiabilityPolicyNumber", "publicLiabilityExpiry"]],
    ["Services", ["supportCoordinationLevel", "participantComplexityExperience", "servicesOfferedBeyondCoordination", "serviceAreas",
      ["serviceRadius", "Service radius", "km"], "serviceMode", "fundingTypeCompatibility"]],
    ["Capacity", ["currentCapacityStatus", "maxParticipantLoad", "availabilityType"]],
    ["Rates and billing", [["hourlyRate", "Hourly rate", "money"], "showRatePublicly", "travelCharges", "billingMethodPreference"]],
    ["Listing and activity", [["isPubliclyListed", "Public listing"], "averageRating", "totalRatings", ["totalCompleted", "Completed bookings"],
      ["totalCancelledByWorker", "Cancelled by you"], ["totalCancelledByClient", "Cancelled by the other side"],
      ["introductoryActionsUsed", "Free actions used"], "seekingPlanManager"]],
    ["Agreements", [...AGREEMENTS, ["complianceDeclaration", "Compliance declaration"], "consentForVerification"]],
  ],
  PARTICIPANT: [
    ["About", ["preferredName", ["participantType", "Acting as"], "ageGroup", "gender", "contactEmail", "contactPhone"]],
    ["Authorised person", [["authorisingPersonName", "Name"], ["authorisingPersonRelationship", "Relationship"], ["authorisingPersonNote", "Note"],
      ["authorityConfirmedAt", "Authority confirmed on"], ["infoAccuracyConfirmedAt", "Information confirmed on"]]],
    ["Location", ["suburb", "postcode", "state", "fullAddress", "privateNote"]],
    ["NDIS plan", [["ndisNumber", "NDIS number"], ["fundingManagementType", "Funding management"], "supportCoordinationFunding",
      ["ndisStartDate", "Plan start date"], ["ndisEndDate", "Plan end date"], "seekingPlanManager"]],
    ["Support needs", ["primaryDisability", "supportNeedsSummary", "supportGoal", "primarySupportNeeds", "preferredSupportType",
      "personalCareSupportLevel", "mobilitySupportNeeds", "communicationNeeds", "communicationPreferences", "behaviourSensoryNotes",
      "medicalConsiderations", "riskSafetyNotes"]],
    ["Worker preferences", ["supportPreferences", "preferredWorkerGender", "languagePreference", "culturalPreference", "skillsRequired",
      "preferredDays", "preferredTime"]],
    ["Emergency contact", [["emergencyContactName", "Name"], ["emergencyContactPhone", "Phone"], ["emergencyContactRelationship", "Relationship"]]],
    ["Agreements", AGREEMENTS],
  ],
  PLAN_MANAGER: [
    ["Organisation", [["pmRoleType", "Role type"], "businessName", "legalEntityName", ["abn", "ABN"], ["acn", "ACN"], "businessStructure", "trustName",
      "directorName", "directorPosition", "yearsInOperation", ["gstRegistered", "GST registered"], ["websiteUrl", "Website", "link"], "languages",
      "publicIntroduction", ["acceptingClients", "Accepting participant enquiries"]]],
    ["Contact", ["businessAddress", "businessSuburb", "businessPostcode", "businessState", "businessPhone", "businessEmail", "financeTeamEmail",
      "accountsPayablePhone", "accountsContactName"]],
    ["NDIS registration (entered by you)", ["ndisRegistrationStatus", "ndisRegistered", "ndisProviderNumber", "registrationExpiryDate",
      "approvedRegistrationGroups"]],
    ["Services", ["planTypesSupported", "servicesProvided", ["silSdaInvoicing", "SIL/SDA invoicing"], "plansRecurringInvoices", "plansOnceOffInvoices",
      "providesBudgetStatements", "statementContactName", "statementContactEmail", "participantTypesSupported", "participantComplexityExperience"]],
    ["Coverage and hours", ["serviceCoverageType", "stateCoverage", "postcodesServed", "timezone", "operatingHours", "phoneSupportHours",
      ["emailResponseSla", "Email response time"]]],
    ["Invoices and payments", ["invoiceTurnaroundTime", "invoiceIntakeMethod", "primaryInvoiceContactEmail", "invoiceReferenceFormat",
      "remittanceAdvice", "paymentEnquiryContactName", "paymentEnquiryContactEmail", "paymentEnquiryContactPhone", "disputeHandlingContact",
      "escalationContactForFailedPayments", "invoiceNotificationEmail"]],
    ["Provider and invoice rules", ["acceptsRegisteredProvidersOnly", "acceptsUnregisteredProviders", "requiresServiceDatesOnInvoices",
      "requiresSupportCategoryCode", "requiresParticipantConsentConfirmation", "requiresServiceAgreementBeforeInvoicing", "invoiceAcceptanceRules",
      "acceptsRecurringClaims", "acceptsOnceOffClaims", "acceptsTransportClaims", "acceptsAlliedHealthInvoices",
      "requiresDocsForHighValueInvoices", "allowsProviderPortalMessaging"]],
    ["Participant linking", [["participantReferenceIdLabel", "Participant reference label"], "participantLinkingMethod", "linkApprovalRequired"]],
    ["Complaints and compliance contacts", ["complaintsContactName", "complaintsContactEmail", "incidentEscalationContact", "privacyContact",
      "recordsRetentionContact", "complianceNoticesEmail", ["smsAlertsEnabled", "SMS alerts"]]],
    ["Staff", ["organisationUserModel", "staffAdminName", "staffAdminEmail", "staffFinanceTeamEmail", "staffSeatsRequired", "staffRoles",
      "adminOnlyBillingMode"]],
    ["Billing", ["subscriptionPlan", "billingContactName", "billingContactEmail", "billingAddress"]],
    ["Declarations and agreements", ["recordKeepingDeclaration", "conflictOfInterestDeclaration", "noMisuseOfFundsDeclaration",
      "taxComplianceDeclaration", "informationAccurateDeclaration", ...AGREEMENTS, "confirmAuthorityToRegister", "confirmDetailsAccurate",
      "consentToVerification", "consentToParticipantLinkingControls", "consentToInvoiceRoutingRules"]],
  ],
};

// ── Formatting ────────────────────────────────────────────────────────────────────────────────────
const ACRONYMS: Record<string, string> = { ndis: "NDIS", abn: "ABN", acn: "ACN", gst: "GST", wwcc: "WWCC", sil: "SIL", sda: "SDA", cpr: "CPR", sms: "SMS", sla: "SLA", url: "URL", id: "ID", pm: "PM" };
const human = (key: string) => {
  const words = key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").trim().toLowerCase().split(/\s+/).map((w) => ACRONYMS[w] ?? w);
  const s = words.join(" ");
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const DAY = (d: string) => d.charAt(0) + d.slice(1).toLowerCase();
const isEmpty = (v: unknown) => v == null || v === "" || (Array.isArray(v) && v.length === 0) || (typeof v === "object" && !Array.isArray(v) && Object.keys(v as Rec).length === 0);
// Internal ids, secrets, progress counters and map coordinates are never listed. Related records (documents, bookings, ...) have their own pages.
const SKIP_KEYS = new Set(["id", "userId", "passwordHash", "profileStep", "updatedAt", "user", "adminTier", "lat", "lng", "parentUserId", "parent", "children", "roles", "notificationPreference", "sessions"]);
const isRelation = (v: unknown) => Array.isArray(v) ? v.some((x) => x && typeof x === "object" && "id" in (x as Rec)) : !!v && typeof v === "object" && "id" in (v as Rec);

function text(v: unknown): string {
  if (isEmpty(v)) return "";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (typeof v === "number") return String(v);
  if (typeof v === "string") {
    if (/^\d{4}-\d{2}-\d{2}(T|$)/.test(v)) {
      const d = new Date(v);
      if (!Number.isNaN(d.getTime())) return d.toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" });
    }
    // Stored codes (SELF_MANAGED, CONTRACTOR) read as words; short codes like NSW or SIL stay as they are.
    if (/^[A-Z][A-Z0-9_]*$/.test(v) && (v.includes("_") || v.length > 3)) return human(v.toLowerCase().replace(/_/g, " "));
    return v;
  }
  if (Array.isArray(v)) return v.map(text).filter(Boolean).join(Array.isArray(v) && v.some((x) => x && typeof x === "object") ? "\n" : ", ");
  const o = v as Rec;
  if ("dayOfWeek" in o && "startTime" in o) return `${DAY(String(o.dayOfWeek))} ${o.startTime}–${o.endTime}`;
  if ("suburb" in o && ("street" in o || "isDefault" in o)) {
    const place = [o.unitApartment, o.street, o.suburb, o.state, o.postcode].filter(Boolean).join(" ");
    return [o.label ? `${o.label}:` : "", place, o.isDefault ? "(default)" : ""].filter(Boolean).join(" ");
  }
  return Object.entries(o).filter(([, x]) => !isEmpty(x)).map(([k, x]) => `${human(k)}: ${text(x)}`).join("\n");
}

function show(v: unknown, kind?: Kind): ReactNode {
  const t = text(v);
  if (!t) return <span className="text-[#9aa0ab]">Not set</span>;
  if (kind === "money") return `$${t}`;
  if (kind === "km") return `${t} km`;
  if (kind === "hours") return `${t} hours`;
  if (kind === "link") return /^https?:\/\//.test(t) ? <a href={t} target="_blank" rel="noreferrer" className="text-[#c91355] underline">Open</a> : t;
  return t;
}

/** `user` is the /users/me user object; without it the panel loads it, and reloads whenever `refreshKey` changes. */
export function AllDetails({ role, user, refreshKey = 0 }: { role: DetailsRole; user?: object | null; refreshKey?: number }) {
  const [loaded, setLoaded] = useState<Rec | null>(null);
  useEffect(() => {
    if (user) return;
    api.get<{ user: Rec }>("/users/me").then((r) => setLoaded(r.user)).catch(() => setLoaded(null));
  }, [user, refreshKey]);
  const u = (user as Rec | null | undefined) ?? loaded;
  if (!u) return null;
  const profile = (u[PROFILE_KEY[role]] as Rec | null) ?? {};
  const sections: [string, Rec, FieldSpec[]][] = [[ACCOUNT[0], u, ACCOUNT[1]], ...SECTIONS[role].map(([t, f]) => [t, profile, f] as [string, Rec, FieldSpec[]])];
  // Every other saved scalar on the account and the role profile, so nothing stored is left out of the list above.
  const listed = new Set(sections.flatMap(([, , fields]) => fields.map((f) => (typeof f === "string" ? f : f[0]))));
  const extra = (src: Rec) => Object.entries(src).filter(([k, v]) => !SKIP_KEYS.has(k) && !listed.has(k) && !isRelation(v) && !isEmpty(v));
  const extras = [...extra(u), ...extra(profile)];

  return (
    <section className="pd-panel" aria-labelledby="all-details-title">
      <div className="pd-panel-head"><h2 id="all-details-title">All details</h2></div>
      <div className="px-6 pb-6">
        <p className="m-0 mb-4 text-sm text-[#69707e]">Everything saved on your account. Use the profile editor or Settings to change these details.</p>
        {/* Two columns only when the panel itself is wide enough; narrow pages (720px forms, phones) get one. */}
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,420px),1fr))] gap-x-10 gap-y-6">
          {sections.map(([title, src, fields]) => (
            <div key={title}>
              <h3 className="m-0 mb-1 text-base font-semibold text-[#17181d]">{title}</h3>
              {fields.map((f) => {
                const [key, label, kind] = typeof f === "string" ? [f, human(f), undefined] : f;
                return (
                  <div key={key} className="pd-review-row">
                    <span>{label}</span>
                    <span className="whitespace-pre-line text-[#17181d]">{show(src[key], kind)}</span>
                  </div>
                );
              })}
            </div>
          ))}
          {extras.length > 0 && (
            <div>
              <h3 className="m-0 mb-1 text-base font-semibold text-[#17181d]">Other saved details</h3>
              {extras.map(([key, value]) => (
                <div key={key} className="pd-review-row">
                  <span>{human(key)}</span>
                  <span className="whitespace-pre-line text-[#17181d]">{show(value)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
