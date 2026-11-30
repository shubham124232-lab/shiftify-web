"use client";
import { ParticipantRequestList } from "@/components/participant/ParticipantRequestList";

// Participant "Support history" (client demo): completed and cancelled arrangements keep their history.
export default function ParticipantHistoryPage() {
  return (
    <ParticipantRequestList
      title="Support history"
      description="Review completed and cancelled arrangements."
      stages={["Completed", "Cancelled"]}
      emptyTitle="No support history yet"
      emptyBody="Completed and cancelled arrangements appear here."
    />
  );
}
