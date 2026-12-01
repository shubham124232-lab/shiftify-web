"use client";
import { ParticipantRequestList } from "@/components/participant/ParticipantRequestList";

// Participant demo "My Support" opens "Upcoming Support": confirmed, in progress and completion reported.
export default function ParticipantSupportPage() {
  return <ParticipantRequestList title="Upcoming Support" stages={["Confirmed", "In progress", "Completion reported"]} />;
}
