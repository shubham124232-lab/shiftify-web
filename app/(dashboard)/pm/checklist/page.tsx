"use client";

// Plan Manager demo "Post-connection checklist": connections with administration still outstanding.
import { PmConnectionList } from "@/components/pm/PmConnections";

export default function PmChecklistPage() {
  return <PmConnectionList readiness />;
}
