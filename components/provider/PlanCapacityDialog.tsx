"use client";

import Link from "next/link";
import { ModalShell } from "@/components/jobs/post/shared";
import { Button } from "@/components/ui/button";

// Provider demo popup "Plan capacity reached": shown when adding a Team Member, Branch or Administrator
// would exceed the plan's Provider-wide limit (backend replies 403 SUBSCRIPTION_LIMIT with the plan message).
export function PlanCapacityDialog({ message, onClose }: { message: string; onClose: () => void }) {
  return (
    <ModalShell title="Plan capacity reached" onClose={onClose}>
      <div className="pd-modal-body">
        <p>{message} Existing confirmed work stays accessible.</p>
      </div>
      <div className="pd-modal-foot">
        <Button variant="outline" onClick={onClose}>Back</Button>
        <Link href="/subscription" className="pd-btn pd-btn-primary">Choose larger plan</Link>
      </div>
    </ModalShell>
  );
}
