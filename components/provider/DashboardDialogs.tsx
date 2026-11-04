"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ModalShell } from "@/components/jobs/post/shared";
import { ProviderStaffingWizard } from "@/components/jobs/post/ProviderStaffingWizard";
import { RequestDetailDialog } from "@/components/provider/RequestDialogs";
import { TeamMemberDialog } from "@/components/provider/TeamMemberDialog";


// Provider "Post a Shift" popup: choose how soon the worker is needed, then the staffing wizard opens in the same popup.
export function PostShiftDialog({ onClose }: { onClose: () => void }) {
  const [viewId, setViewId] = useState<string | null>(null);
  if (viewId) return <RequestDetailDialog jobId={viewId} own onClose={onClose} />;
  // The demo opens the staffing form straight away; the timing lane is chosen on its first step.
  return <ProviderStaffingWizard tier="RAPID" onClose={onClose} onViewRequest={setViewId} />;
}

// "Service or specific capacity?" chooser, shared by the dashboard Create popup and the Services & Capacity page.
export function ServiceOrCapacityDialog({ onClose, onBack, onPick }: { onClose: () => void; onBack?: () => void; onPick?: (kind: "service" | "capacity") => void }) {
  const router = useRouter();
  const go = (href: string) => { onClose(); router.push(href); };
  const pick = (kind: "service" | "capacity") => (onPick ? onPick(kind) : go(`/provider/services?wizard=${kind}`));
  return (
    <ModalShell title="Service or specific capacity?" onClose={onClose}>
      <div className="pd-modal-body">
        <div className="pd-grid2">
          <article className="pd-record-card">
            <h3>Service availability</h3>
            <p className="pd-card-body">General service intake and ongoing referrals.</p>
            <button type="button" className="pd-btn pd-btn-primary" onClick={() => pick("service")}>Start service listing</button>
          </article>
          <article className="pd-record-card">
            <h3>Capacity slot</h3>
            <p className="pd-card-body">Exact days, times and quantity you can deliver.</p>
            <button type="button" className="pd-btn pd-btn-primary" onClick={() => pick("capacity")}>Start capacity slot</button>
          </article>
        </div>
      </div>
      <div className="pd-modal-foot"><Button variant="outline" onClick={onBack ?? onClose}>{onBack ? "Back" : "Close"}</Button></div>
    </ModalShell>
  );
}

// Provider "Create" popup: the three things a Provider creates outside a staffing request.
export function CreateDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [chooser, setChooser] = useState(false);
  const [addingMember, setAddingMember] = useState(false);
  const go = (href: string) => { onClose(); router.push(href); };

  if (addingMember) return <TeamMemberDialog onClose={onClose} onSaved={() => { onClose(); router.push("/provider/team-availability"); }} />;
  if (chooser) return <ServiceOrCapacityDialog onClose={onClose} onBack={() => setChooser(false)} />;

  return (
    <ModalShell title="Create" onClose={onClose}>
      <div className="pd-modal-body">
        <div className="pd-buttons">
          <button type="button" className="pd-btn pd-btn-primary" onClick={() => setChooser(true)}>Post services / capacity</button>
          <button type="button" className="pd-btn" onClick={() => go("/provider/housing?wizard=housing")}>List housing vacancy</button>
          <button type="button" className="pd-btn" onClick={() => setAddingMember(true)}>Add internal team member</button>
        </div>
      </div>
      <div className="pd-modal-foot"><Button variant="outline" onClick={onClose}>Close</Button></div>
    </ModalShell>
  );
}
