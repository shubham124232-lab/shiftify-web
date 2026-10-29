// Section tabs shared by the coordinator Find Support pages.
export type FindTab = "FIND" | "SAVED" | "ALERTS" | "NETWORK" | "REPLACEMENT";

export function FIND_TABS(active: FindTab) {
  return [
    { label: "Workers & Providers", href: "/find", active: active === "FIND" },
    { label: "Saved professionals", href: "/saved-professionals", active: active === "SAVED" },
    { label: "Saved searches & alerts", href: "/jobs/alerts", active: active === "ALERTS" },
    { label: "Network & housing", href: "/find/network", active: active === "NETWORK" },
    { label: "Replacement desk", href: "/find/replacement-desk", active: active === "REPLACEMENT" },
  ];
}
