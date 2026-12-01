// Provider Participants: shared case shape and status labels (list page and case page).
export interface ParticipantCase {
  id: string; name: string; service: string; suburb: string; branchId: string | null; branch: string | null;
  owner: string | null; status: "PENDING" | "ACTIVE" | "WITHDRAWN" | "ARCHIVED"; authorityRecordedAt: string | null; createdAt: string; canPost: boolean;
}

export const CASE_STATUS_LABEL: Record<ParticipantCase["status"], string> = {
  PENDING: "Pending authority", ACTIVE: "Active", WITHDRAWN: "Authority withdrawn", ARCHIVED: "Archived",
};
