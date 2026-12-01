"use client";

// One status dropdown shared by the Provider list pages, matching the client demo.
export const PROVIDER_STATUS_FILTERS = [
  "Live", "New", "Draft", "Pending", "Confirmed", "Accepted", "Paused", "Filled", "Expired", "Archived", "Current", "Available",
] as const;
export type ProviderStatusFilter = "" | (typeof PROVIDER_STATUS_FILTERS)[number];

/** Which saved listings (services, housing) a shared status covers. Statuses a listing cannot have match none. */
export function matchesListingStatus(status: string, expiresAt: string | null | undefined, filter: ProviderStatusFilter) {
  const expired = !!expiresAt && new Date(expiresAt) < new Date();
  if (!filter) return true;
  if (filter === "Live" || filter === "Available") return status === "ACTIVE";
  if (filter === "Current") return status === "ACTIVE" && !expired;
  if (filter === "Expired") return expired;
  if (filter === "Archived") return status === "CLOSED";
  return status === filter.toUpperCase();
}

export function StatusFilter({ value, onChange, className }: { value: ProviderStatusFilter; onChange: (v: ProviderStatusFilter) => void; className?: string }) {
  return (
    <select className={className} value={value} onChange={(e) => onChange(e.target.value as ProviderStatusFilter)} aria-label="Status">
      <option value="">All</option>
      {PROVIDER_STATUS_FILTERS.map((s) => <option key={s} value={s}>{s}</option>)}
    </select>
  );
}
