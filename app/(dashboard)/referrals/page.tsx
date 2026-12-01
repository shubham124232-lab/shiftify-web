"use client";

// Plan Manager demo "Active Referrals". Each referral opens its own page (/pm/referrals/[id]) with Overview,
// Responses, Invitations, Notes and Activity, where Edit, Pause, Invite, Repost, Reassign, Record and Close live.
import { PmReferralList } from "@/components/pm/PmReferralList";

export default function PmReferralsPage() {
  return <PmReferralList />;
}
