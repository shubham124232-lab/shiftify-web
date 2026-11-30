"use client";

// Participant "Find Support" (client demo): choose the kind of support first, then browse or post a request.
// Saving a profile never reserves a worker or confirms suitability.
import Link from "next/link";
import { HeartHandshake, Home, Building2, Sunrise, HelpCircle, Search, Plus } from "lucide-react";
import { PageHeader } from "@/components/dashboard/page-header";

const KINDS = [
  { icon: HeartHandshake, title: "Everyday support", body: "Personal care, help at home, community access, transport and more.",
    actions: [{ label: "Browse workers", href: "/workers/available" }, { label: "Post a support request", href: "/jobs/post", primary: true }] },
  { icon: Home, title: "Support at home (SIL)", body: "Help and supervision with daily life at home.",
    actions: [{ label: "Post a SIL request", href: "/jobs/post", primary: true }] },
  { icon: Building2, title: "Specialist housing (SDA)", body: "Housing designed for people with very high support needs.",
    actions: [{ label: "Describe what you need", href: "/jobs/post", primary: true }] },
  { icon: Sunrise, title: "Short stays & respite", body: "Explore short stays and support when a break is needed.",
    actions: [{ label: "Post a respite request", href: "/jobs/post", primary: true }] },
  { icon: HelpCircle, title: "Something else", body: "Tell us what you need if you are not sure where it fits.",
    actions: [{ label: "Find a Support Coordinator", href: "/coordinators/available" }, { label: "Post a request", href: "/jobs/post", primary: true }] },
];

export default function ParticipantFindSupportPage() {
  return (
    <>
      <PageHeader title="Find Support" description="Choose the kind of support you are looking for. You can explore at your own pace."
        actions={<Link href="/saved-professionals" className="pd-btn">Saved professionals</Link>} />
      <div className="ws-page">
        <section className="pd-panel">
          <div className="pd-panel-head"><h2>What are you looking for?</h2></div>
          <div className="grid gap-4 p-6 sm:grid-cols-2 xl:grid-cols-3">
            {KINDS.map((k) => (
              <div key={k.title} className="flex flex-col rounded-xl border border-[#e4e6ed] p-5">
                <k.icon className="h-6 w-6 text-[#c91355]" strokeWidth={1.7} />
                <h3 className="m-0 mt-3 text-base font-extrabold text-[#17181d]">{k.title}</h3>
                <p className="m-0 mt-1 flex-1 text-sm text-[#69707e]">{k.body}</p>
                <div className="pd-buttons mt-4">
                  {k.actions.map((a) => <Link key={a.label} href={a.href} className={`pd-btn pd-btn-sm${"primary" in a && a.primary ? " pd-btn-primary" : ""}`}>{a.label}</Link>)}
                </div>
              </div>
            ))}
          </div>
        </section>
        <section className="pd-panel pd-panel-pad">
          <h2 className="m-0 text-base font-extrabold text-[#17181d]">Not sure about your funding?</h2>
          <p className="m-0 mt-1 text-sm text-[#69707e]">You can still post a request with funding recorded as Unknown — it stays Unknown until you confirm it. Finding support and posting requests are free for participants.</p>
          <div className="pd-buttons mt-4"><Link href="/workers/available" className="pd-btn"><Search />Browse workers and providers</Link><Link href="/jobs/post" className="pd-btn pd-btn-primary"><Plus />Post a support request</Link></div>
        </section>
      </div>
    </>
  );
}
