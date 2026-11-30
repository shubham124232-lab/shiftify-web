// Stored funding values and the labels the demo shows for them.
export const FUNDING_ROUTES = [
  { v: "SIL Funded", l: "SIL" }, { v: "SDA Funded", l: "SDA" }, { v: "Respite Funding", l: "Respite" },
  { v: "Private Contribution", l: "Private contribution" }, { v: "Mixed", l: "Discuss case by case" },
];
export const fundingLabel = (v: string) => FUNDING_ROUTES.find((f) => f.v === v)?.l ?? v;

// Display labels for Home and Living vacancy types (Provider demo "List a vacancy").
export const VACANCY_LABEL: Record<string, string> = {
  SIL: "SIL",
  SDA: "SDA",
  SIL_SDA: "SIL + SDA",
  RESPITE: "Respite",
  MEDIUM_TERM: "MTA",
  SHORT_TERM: "STA",
  SUPPORTED_HOUSING: "Supported housing",
  OTHER: "ILO / other",
};
