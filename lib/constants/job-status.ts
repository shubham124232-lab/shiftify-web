/** One label map for a request's booking state, used wherever a request status is shown. */
export type BookingStateInput = {
  status: string;
  workerConfirmedAt?: string | null;
  assignedWorker?: { name?: string | null } | null;
  assignedWorkerName?: string | null;
};

const PLAIN: Record<string, string> = {
  DRAFT: "Draft",
  OPEN: "Open",
  OFFERED: "Offer sent",
  IN_PROGRESS: "In progress",
  COMPLETED: "Completion reported",
  CONFIRMED: "Completed",
  CANCELLED: "Cancelled",
};

export function bookingStateLabel(job: BookingStateInput): string {
  if (job.status === "ASSIGNED") {
    const name = (job.assignedWorker?.name ?? job.assignedWorkerName ?? "").trim().split(/\s+/)[0];
    return name ? `Confirmed · ${name} is coming` : "Confirmed – worker to be assigned";
  }
  return PLAIN[job.status] ?? job.status.replace(/_/g, " ");
}
