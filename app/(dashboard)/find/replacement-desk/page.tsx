"use client";

import { WorkspacePage, Panel, SubTabs, OutlineButton } from "@/components/coordinator/workspace-ui";
import { FIND_TABS } from "@/components/coordinator/pages/find-tabs";

// Coordinator "Replacement desk" tab of Find Support (approved SC workspace).
export default function ReplacementDeskPage() {
  return (
    <WorkspacePage
      title="Replacement workspace"
      description="Speed adds a focused sourcing view. Core replacement remains available in Confirmed Support."
      actions={<OutlineButton href="/subscription">View subscription</OutlineButton>}
    >
      <SubTabs items={FIND_TABS("REPLACEMENT")} />
      <Panel title="Replacement desk">
        <p className="m-0 text-sm text-slate-600">Requires the Speed add-on.</p>
      </Panel>
    </WorkspacePage>
  );
}
