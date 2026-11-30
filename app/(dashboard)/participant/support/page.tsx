"use client";
import { ParticipantRequestList } from "@/components/participant/ParticipantRequestList";

// Participant "My Support" (client demo): confirmed arrangements appear only after the participant's choice, worker
// acceptance and final checks. A worker's completion report waits here for the participant's review.
export default function ParticipantSupportPage() {
  return (
    <ParticipantRequestList
      title="Upcoming Support"
      description="Confirmed arrangements, support in progress and completion reports waiting for your review."
      stages={["Confirmed", "In progress", "Completion reported"]}
      emptyTitle="No confirmed support yet"
      emptyBody="Your upcoming arrangements appear after all required parties agree."
    />
  );
}
