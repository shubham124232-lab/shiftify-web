export interface WorkerCheck {
  key: string; label: string; scope: "CORE" | "SERVICE"; appliesTo: string; explanation: string;
  status: string; statusLabel: string; checkedAt: string | null; expiresAt: string | null; nextAction: string | null;
}
export interface EngagementReview { id: string; engagingParty: string; jobId: string | null; createdAt: string; stale: boolean }
export interface WorkerChecksDetail {
  worker: { id: string; name: string; avatarUrl: string | null };
  summary: string; coreComplete: boolean; newWorkRestricted: boolean; restrictedServices: string[]; expiringSoon: string[];
  checks: WorkerCheck[]; reviews: EngagementReview[];
}
export interface WorkerChecksRow {
  worker: { id: string; name: string; avatarUrl: string | null };
  summary: string; coreComplete: boolean; newWorkRestricted: boolean; restrictedServices: string[];
  lastReview: (EngagementReview & { stale: boolean }) | null;
}
export const fmtDay = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" }) : null);
export const statusTone = (s: string): "green" | "amber" | "red" | "slate" =>
  s === "CHECKED" ? "green" : ["EXPIRED", "SUSPENDED", "REVOKED", "MORE_INFO_NEEDED", "UNABLE_TO_VERIFY"].includes(s) ? "red" : s === "NOT_APPLICABLE" ? "slate" : "amber";

// Plain document list served by /worker-checks since 2026-11-30 (the check types above are no longer served).
export interface SubmittedDoc { id: string; docType: string; title: string | null; uploadedAt: string; expiryDate: string | null }
export interface WorkerDocumentsRow { worker: { id: string; name: string; avatarUrl: string | null }; documentCount: number }
export interface WorkerDocumentsDetail { worker: { id: string; name: string; avatarUrl: string | null }; documents: SubmittedDoc[] }
