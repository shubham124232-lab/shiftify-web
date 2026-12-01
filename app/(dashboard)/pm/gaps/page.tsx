"use client";

// Plan Manager demo "Service Gaps": the referral list filtered to unresolved service gaps.
import { PmReferralList } from "@/components/pm/PmReferralList";

export default function PmGapsPage() {
  return <PmReferralList gaps />;
}
