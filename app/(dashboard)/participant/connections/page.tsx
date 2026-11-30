"use client";
import { ParticipantRequestList } from "@/components/participant/ParticipantRequestList";

// Participant "Connections" (client demo): requests with a response. A response opens a request-linked conversation but
// never confirms support. Sending an offer and its acceptance (which confirms the booking) are the next two steps.
export default function ParticipantConnectionsPage() {
  return (
    <ParticipantRequestList
      title="Connections"
      description="Track the current stage of each support arrangement. A response opens a conversation but does not confirm support."
      stages={["Responses received", "Offer sent"]}
      emptyTitle="No connections yet"
      emptyBody="When a Provider or worker responds to one of your requests, the conversation appears here."
    />
  );
}
