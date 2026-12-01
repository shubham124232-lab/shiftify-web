"use client";
import { ParticipantRequestList } from "@/components/participant/ParticipantRequestList";

// Participant demo "Support history": completed and cancelled arrangements.
export default function ParticipantHistoryPage() {
  return <ParticipantRequestList title="Support history" description="Review completed and cancelled arrangements." stages={["Completed", "Cancelled"]} />;
}
