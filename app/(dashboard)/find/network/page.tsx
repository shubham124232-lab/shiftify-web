"use client";

import { WorkspacePage, Panel, SubTabs, Empty, OutlineButton } from "@/components/coordinator/workspace-ui";
import { FIND_TABS } from "@/components/coordinator/pages/find-tabs";

// Coordinator "Network & housing" tab of Find Support (approved SC workspace).
export default function NetworkHousingPage() {
  return (
    <WorkspacePage title="Network & housing" description="Discover professional contacts and Home & Living options.">
      <SubTabs items={FIND_TABS("NETWORK")} />
      <p className="m-0 text-[13px] text-[#69707e]">
        Listings are enquiries, not confirmed capacity or suitability. SIL support and SDA housing are distinct.
      </p>
      <Panel title="Expanded network with Growth" action={<OutlineButton href="/subscription">View Growth</OutlineButton>}>
        <p className="m-0 text-sm text-slate-600">
          Growth provides expanded professional network access. Ordinary worker and Provider discovery remains available in Find Support.
        </p>
      </Panel>
      <Panel title="Your network enquiries"><Empty>No enquiries recorded.</Empty></Panel>
    </WorkspacePage>
  );
}
