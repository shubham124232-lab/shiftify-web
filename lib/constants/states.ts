// The eight Australian states and territories. Every State field on the site
// is a dropdown of these codes, so the same value is saved everywhere.
export const AU_STATES = ["ACT", "NSW", "NT", "QLD", "SA", "TAS", "VIC", "WA"] as const;
export type AuState = (typeof AU_STATES)[number];
