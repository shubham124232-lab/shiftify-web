"use client";
import { ParticipantRequestList } from "@/components/participant/ParticipantRequestList";

// Participant demo "Connections": the request list, limited to requests with at least one response.
export default function ParticipantConnectionsPage() {
  return <ParticipantRequestList title="Connections" withResponses />;
}
