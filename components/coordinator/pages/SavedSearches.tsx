"use client";

// Coordinator "Saved searches & alerts" tab of Find Support (approved SC workspace).

import { useEffect, useState } from "react";
import { listSavedSearches, updateSavedSearch, deleteSavedSearch, type SavedSearch } from "@/lib/api/saved-searches";
import { JOB_CATEGORIES } from "@/lib/constants/categories";
import {
  WorkspacePage, Panel, SubTabs, Empty, ErrorNote, OutlineButton, useCoordinatorParticipants, useParticipantScope,
} from "@/components/coordinator/workspace-ui";
import { FIND_TABS } from "@/components/coordinator/pages/find-tabs";

function summary(s: SavedSearch): string {
  const f = s.filters;
  return [
    f.category ? (JOB_CATEGORIES.find((c) => c.value === f.category)?.label ?? f.category) : null,
    f.suburb, f.state,
  ].filter(Boolean).join(" · ") || "Any professional";
}

export function CoordinatorSavedSearches() {
  const participants = useCoordinatorParticipants();
  const [participant, setParticipant] = useParticipantScope();
  const [searches, setSearches] = useState<SavedSearch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  function load() {
    listSavedSearches().then(setSearches).catch((e) => setError(e.message)).finally(() => setLoading(false));
  }
  useEffect(load, []);

  async function run(id: string, fn: () => Promise<unknown>, fail: string) {
    setBusy(id);
    try { await fn(); load(); } catch (e) { setError(e instanceof Error ? e.message : fail); } finally { setBusy(null); }
  }

  return (
    <WorkspacePage
      title="Saved Searches & Alerts"
      description="Save useful filters and control in-app and email updates."
      participantView={{ value: participant, onChange: setParticipant, participants }}
      actions={<OutlineButton href="/find">New saved search</OutlineButton>}
    >
      <SubTabs items={FIND_TABS("ALERTS")} />
      {error && <ErrorNote>{error}</ErrorNote>}
      <Panel title="Your saved searches" bodyClassName="px-5">
        {loading ? <Empty>Loading…</Empty> : !searches.length ? <Empty>No saved searches yet.</Empty> : (
          <div className="divide-y divide-[#e4e6ed]">
            {searches.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-4 py-5">
                <div className="min-w-0">
                  <p className="m-0 text-sm font-extrabold text-[#17181d]">{s.label || "Saved search"}</p>
                  <p className="mt-1 text-xs text-slate-500">{summary(s)}</p>
                  <p className="mt-1.5 text-xs text-slate-500">Matching alerts: {s.isActive ? "In-app and email on" : "Off"}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <OutlineButton href="/find">Run search</OutlineButton>
                  <OutlineButton disabled={busy === s.id} onClick={() => run(s.id, () => updateSavedSearch(s.id, { isActive: !s.isActive }), "Could not update this alert.")}>
                    {s.isActive ? "Turn alerts off" : "Turn alerts on"}
                  </OutlineButton>
                  <OutlineButton className="!border-brand-100 !bg-brand-50 !text-[#c91355]" disabled={busy === s.id} onClick={() => run(s.id, () => deleteSavedSearch(s.id), "Could not delete this alert.")}>Delete</OutlineButton>
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </WorkspacePage>
  );
}
