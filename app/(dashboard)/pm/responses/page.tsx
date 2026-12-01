"use client";

// Plan Manager demo "Provider Responses": response cards with View profile, Shortlist, Compare, Message,
// Propose to participant and Decline, "Compare selected", and "Approach a professional".
import { inScope, usePmScope } from "@/components/pm/PmParticipantSwitcher";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { Notice, type PmReferral, type PmResponse } from "@/components/pm/pm-shared";
import { ResponseCards } from "@/components/pm/PmResponses";
import { ApproachPanel } from "@/components/pm/PmReferralBits";

export default function PmResponsesPage() {
  const [rows, setRows] = useState<PmResponse[] | null>(null);
  const [scope] = usePmScope();
  const [names, setNames] = useState<Record<string, string>>({});
  const [referral, setReferral] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => { setReferral(new URLSearchParams(window.location.search).get("referral") ?? ""); }, []);
  const load = useCallback(() => Promise.all([
    api.get<{ responses: PmResponse[] }>("/pm/workspace/responses").then((r) => setRows(r.responses ?? [])),
    api.get<{ referrals: PmReferral[] }>("/pm/workspace/referrals").then((r) => setNames(Object.fromEntries((r.referrals ?? []).map((x) => [x.id, x.participantShort ?? ""])))),
  ]).catch((e) => { setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not load responses" }); setRows((x) => x ?? []); }), []);
  useEffect(() => { void load(); }, [load]);

  const shown = (rows ?? []).filter((r) => inScope(scope, r.referral.forParticipantUserId) && (!referral || r.referral.id === referral) && r.status !== "WITHDRAWN");
  return (
    <>
      <PageHeader title="Provider Responses" description="Compare service fit, participant preferences and administrative readiness." />
      <div className="ws-page">
        <Notice msg={msg} />
        <section className="pd-panel">
          <div className="pd-panel-head"><h2>Responses received</h2></div>
          <div className="px-6 pb-6">
            {rows === null ? <div className="pd-quiet-empty">Loading…</div>
              : <ResponseCards rows={shown} participantName={(r) => names[r.referral.id] ?? ""} reload={load} onMsg={setMsg} />}
          </div>
        </section>
        <ApproachPanel onDone={(text) => { setMsg({ ok: true, text }); void load(); }} />
      </div>
    </>
  );
}
