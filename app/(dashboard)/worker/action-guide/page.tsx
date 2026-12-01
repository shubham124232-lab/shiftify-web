"use client";

// Support Worker demo "Your introductory actions" (How actions work): what uses one of the 10 once-only actions.
import Link from "next/link";
import { PageHeader } from "@/components/dashboard/page-header";
import { WorkerAccessStrip } from "@/components/worker/WorkerAccess";

export default function WorkerActionGuidePage() {
  const row = (title: string, sub: string, href: string, label: string, primary = false) => (
    <article className="pd-request-row">
      <div><strong className="text-[15px] text-[#17181d]">{title}</strong><p className="m-0 text-sm text-[#555a68]">{sub}</p></div>
      <div className="pd-row-end"><Link href={href} className={`pd-btn pd-btn-sm${primary ? " pd-btn-primary" : ""}`}>{label}</Link></div>
    </article>
  );
  return (
    <>
      <PageHeader title="Your introductory actions" description="10 actions issued once to an eligible verified worker. No expiry." />
      <div className="ws-page">
        <WorkerAccessStrip />
        <section className="pd-panel">
          <div className="pd-panel-head"><h2>What uses an action?</h2></div>
          <div style={{ padding: "8px 0" }}>
            {row("Connect to a public request", "One action is used on successful public submission. Viewing and saving do not use an action.", "/jobs", "Find requests", true)}
            {row("After all 10 are used", "Choose Basic or a $9.99 Shift Pass for the next public connection.", "/subscription", "Compare access")}
          </div>
        </section>
        <section className="pd-panel">
          <div className="pd-panel-head"><h2>What does not use an action?</h2></div>
          <div className="space-y-1 p-6 text-sm text-[#17181d]">
            <p className="m-0">✓ Browse or save a shift</p>
            <p className="m-0">✓ Receive a Direct Connect invitation</p>
            <p className="m-0">✓ Message an existing connection</p>
            <p className="m-0">✓ Manage confirmed support</p>
            <p className="m-0">✓ Receive or accept a Provider internal assignment</p>
          </div>
        </section>
        <p className="pd-info-banner">Invitation responses do not deduct public introductory actions. The introductory allowance does not reset monthly. Existing work remains accessible when new-action access ends.</p>
      </div>
    </>
  );
}
