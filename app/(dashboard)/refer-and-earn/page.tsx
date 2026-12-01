"use client";

// Support Coordinator "Refer & Earn": own code and link, one combined 0–10 counter, referral activity.
// Same /refer-and-earn/me data as the Provider page.

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { UserRole } from "@/lib/types";
import {
  WorkspacePage, Panel, Chip, Empty, ErrorNote, OutlineButton, PrimaryButton, BORDER,
} from "@/components/coordinator/workspace-ui";

interface Referral { id: string; name: string; role: string; status: "PENDING" | "QUALIFIED" | "NOT_ELIGIBLE"; reason: string | null; createdAt: string }
interface Data {
  eligible: boolean; ineligibleReason: string | null; code: string; target: number; qualified: number;
  progress?: number; rewardUnlocked: boolean; rewardCovers: string | null; rewardNote?: string | null; referrals: Referral[];
}

const STATUS: Record<Referral["status"], { label: string; tone: "amber" | "green" | "slate" }> = {
  PENDING: { label: "Pending", tone: "amber" },
  QUALIFIED: { label: "Qualified", tone: "green" },
  NOT_ELIGIBLE: { label: "Not eligible", tone: "slate" },
};

export default function CoordinatorReferAndEarnPage() {
  const { activeRole } = useAuth();
  // Support Worker guide (5 Nov 2026): the same combined counter, but the reward is the next month of Basic free.
  const PLAN = activeRole === "SUPPORT_WORKER" ? "Basic" : "Pro";
  // Support Worker demo wording; the Coordinator wording is unchanged.
  const W = activeRole === "SUPPORT_WORKER";
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<"code" | "link" | null>(null);

  useEffect(() => {
    api.get<Data>("/refer-and-earn/me").then(setData).catch((e) => setError(e instanceof Error ? e.message : "Could not load Refer & Earn"));
  }, []);

  const link = data && typeof window !== "undefined" ? `${window.location.origin}/register?ref=${data.code}` : "";
  async function copy(kind: "code" | "link") {
    if (!data) return;
    try { await navigator.clipboard.writeText(kind === "code" ? data.code : link); setCopied(kind); setTimeout(() => setCopied(null), 1800); } catch { setError("Could not copy. Select the text and copy it manually."); }
  }
  // Counter toward the next free month; each block of 10 qualifying registrations unlocks one.
  const towards = data ? (data.progress ?? Math.min(data.qualified, data.target)) : 0;
  const remaining = data ? Math.max(0, data.target - towards) : 0;

  return (
    <WorkspacePage title="Refer & Earn" description={W ? (data && !data.eligible ? "A benefit for subscribed Independent Support Workers." : "Invite your network. Get your next month of Basic on us.") : "Help more independent professionals join Shiftify."}>
      {error && <ErrorNote>{error}</ErrorNote>}
      {!data ? (!error && <Empty>Loading…</Empty>) : !data.eligible ? (
        <Panel title={W ? "Unlock referral rewards with a subscription" : "Refer & Earn is for subscribers"}>
          <p className="m-0 text-sm text-slate-600">Activate {PLAN} to earn referral rewards. Free, Shift Pass and pay-as-you-go users do not earn rewards.</p>
          <PrimaryButton href="/subscription" className="mt-4">View {PLAN} {activeRole === UserRole.COORDINATOR ? "subscription" : "membership"}</PrimaryButton>
        </Panel>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-[22px] md:grid-cols-2">
            <Panel title={W ? "Your progress" : data.rewardUnlocked ? `Next month of ${PLAN} free unlocked` : `Invite ${data.target} professionals. Get your next month of ${PLAN} free.`}>
              <p className="text-sm text-slate-600">One combined counter across Providers, Independent Support Workers and Support Coordinators.</p>
              <p className="mt-4 flex items-baseline gap-2">
                <span className="text-[30px] font-extrabold leading-none text-[#17181d]">{data.rewardUnlocked ? data.target : towards}</span>
                <span className="text-sm font-semibold text-slate-500">/ {data.target} qualifying registrations</span>
              </p>
              <div className="mt-3 h-1 w-full max-w-md rounded-full bg-slate-100">
                <div className="h-1 rounded-full bg-brand-600" style={{ width: `${data.rewardUnlocked ? 100 : Math.min(100, (towards / Math.max(1, data.target)) * 100)}%` }} />
              </div>
              <p className="mt-3 text-sm text-slate-800">
                {data.rewardUnlocked
                  ? `Reward recorded for your next eligible ${PLAN} monthly renewal${data.rewardCovers ? `, covering the billing cycle after ${new Date(data.rewardCovers).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" })}` : ""}.`
                  : `${towards} / ${data.target} qualifying referrals — ${remaining} more to unlock your next month of ${PLAN} free.`}
              </p>
              {data.rewardNote && <p className="mt-2 text-xs text-amber-700">{data.rewardNote}</p>}
              <p className="mt-2 text-xs text-slate-500">The reward is one free month of {PLAN}, up to $49.99. Add-ons are billed separately. No cash payout, and an upgrade doesn&apos;t increase the reward.</p>
              <p className="mt-2 text-xs text-slate-500">A registration counts after contact verification and profile completion. No subscription purchase is required to count.</p>
            </Panel>
            <div className={W ? "md:order-first" : undefined}>
            <Panel title={W ? "Your referral link" : "Your referral code"}>
              <div className="flex flex-wrap items-center gap-3">
                <span className={`rounded-lg border ${BORDER} bg-slate-50 px-3 py-3 font-mono text-lg font-bold tracking-[3px] text-[#17181d]`}>{data.code}</span>
                <OutlineButton onClick={() => void copy("code")}>{copied === "code" ? "Copied ✓" : "Copy code"}</OutlineButton>
              </div>
              {W ? (
                <>
                  <label className="mt-4 block text-[13px] font-medium text-[#17181d]">Referral link
                    <input readOnly value={link} onFocus={(e) => e.currentTarget.select()} className={`mt-1.5 w-full rounded-lg border ${BORDER} bg-slate-50 px-3 py-2 text-sm`} />
                  </label>
                  <PrimaryButton onClick={() => void copy("link")} className="mt-4">{copied === "link" ? "Link copied ✓" : "Copy link"}</PrimaryButton>
                </>
              ) : (
                <PrimaryButton onClick={() => void copy("link")} className="mt-4">{copied === "link" ? "Link copied ✓" : "Copy referral link"}</PrimaryButton>
              )}
              <p className="mt-3 text-sm text-slate-600">Your new referred customer receives 50% off their first eligible monthly subscription. Later renewals are at full price.</p>
            </Panel>
            </div>
          </div>
          <Panel title={W ? "Your referrals" : "Referral activity"} bodyClassName="px-5">
            {!data.referrals.length ? <Empty>No referrals yet. Share your code or link to get started.</Empty> : (
              <div className="divide-y divide-[#e4e6ed]">
                <div className="grid grid-cols-[1fr_auto] gap-3 py-3 text-[11px] font-bold text-[#69707e]"><span>Referred professional</span><span>Role · Registration status</span></div>
                {data.referrals.map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-3 py-4">
                    <div>
                      <p className="text-sm font-bold text-[#17181d]">{r.name}</p>
                      <p className="mt-1 text-xs text-slate-500">{r.role} · {new Date(r.createdAt).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" })}{r.reason ? ` · ${r.reason}` : ""}</p>
                    </div>
                    <Chip tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Chip>
                  </div>
                ))}
              </div>
            )}
          </Panel>
          <p className="text-xs leading-relaxed text-slate-500">
            Only active subscribed referrers earn rewards. Free, Shift Pass and pay-as-you-go accounts do not earn. Self-referrals, duplicate identities, internal / managed workers, extra branches and Plan Managers do not count. One code or promotional offer per first subscription. Rewards cannot be exchanged for cash. Annual reward application is reviewed separately; annual membership is not shortened automatically.
          </p>
        </>
      )}
    </WorkspacePage>
  );
}
