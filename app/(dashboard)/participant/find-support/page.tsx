"use client";

// Participant "Find Support" (Participant demo): five topic cards with an explanation for the chosen topic, the
// funding guide, then workers and Providers with "Who would you like to see?" and "Support needed" filters.
// Saving a profile never reserves a worker or confirms suitability.
import { WorkerChecksButton } from "@/components/shared/WorkerChecksButton";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";

const TOPICS = [
  { id: "everyday", title: "Everyday support", description: "Personal care, help at home, community access, transport and more." },
  { id: "sil", title: "Support at home (SIL)", description: "Help and supervision with daily life at home." },
  { id: "sda", title: "Specialist housing (SDA)", description: "Housing designed for people with very high support needs." },
  { id: "respite", title: "Short stays & respite", description: "Explore short stays and support when a break is needed." },
  { id: "other", title: "Something else", description: "Tell us what you need if you are not sure where it fits." },
];
const EXPLANATION: Record<string, string> = {
  everyday: "Browse workers and providers, or post a request describing the support you need.",
  sil: "SIL is support at home, such as help or supervision with daily activities. It is different from housing. SIL funding and provider requirements depend on individual circumstances.",
  sda: "SDA is specialist housing, separate from support services such as SIL. Eligibility, funding and a suitable vacancy need to be checked.",
  respite: "Short stays and respite can include different arrangements. Discuss your needs, availability and funding with a suitable provider.",
  other: "You can describe your needs in a support request or ask your support coordinator to help you explore options.",
};
const SERVICES: [string, string][] = [
  ["All", ""], ["Community Access", "COMMUNITY_ACCESS"], ["Personal Care", "PERSONAL_CARE"], ["Daily Living", "DOMESTIC_ASSISTANCE"],
  ["Transport", "TRANSPORT"], ["Overnight Support", "OVERNIGHT_SUPPORT"],
];
const TYPES: [string, string][] = [["All", "BOTH"], ["Support Worker", "SUPPORT_WORKER"], ["Provider", "PROVIDER"]];
const SERVICE_LABEL: Record<string, string> = Object.fromEntries(SERVICES.filter(([, v]) => v).map(([l, v]) => [v, l]));

interface Result {
  kind: "SUPPORT_WORKER" | "PROVIDER"; userId: string; user: { name: string };
  businessName?: string | null; servicesOffered?: string[] | null; coreServices?: string[] | null;
  documentStatus: "COMPLETE" | "INCOMPLETE"; isAvailableNow?: boolean; currentCapacityStatus?: string | null;
}

export default function ParticipantFindSupportPage() {
  const [topic, setTopic] = useState("everyday");
  const [type, setType] = useState("BOTH");
  const [service, setService] = useState("");
  const [people, setPeople] = useState<Result[] | null>(null);
  const [saved, setSaved] = useState<string[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    setPeople(null);
    const q = new URLSearchParams({ searchType: type, ...(service ? { service } : {}), limit: "24" });
    api.get<{ items: Result[] }>(`/professional-search?${q}`).then((r) => setPeople(r.items ?? [])).catch(() => setPeople([]));
  }, [type, service]);
  useEffect(() => {
    api.get<{ saved: { professionalUserId: string }[] }>("/saved-professionals").then((r) => setSaved((r.saved ?? []).map((s) => s.professionalUserId))).catch(() => {});
  }, []);

  async function save(id: string) {
    setMsg(null);
    try {
      if (saved.includes(id)) return;
      await api.post("/saved-professionals", { professionalUserId: id });
      setSaved((x) => [...x, id]);
      setMsg("Saved list updated.");
    } catch (e) { setMsg(e instanceof Error ? e.message : "Could not save"); }
  }

  const t = TOPICS.find((x) => x.id === topic)!;
  const post = (label: string, primary = true) => <Link href="/jobs/post" className={`pd-btn pd-btn-sm${primary ? " pd-btn-primary" : ""}`}>{label}</Link>;
  const team = <Link href="/participant/support-team" className="pd-btn pd-btn-sm">Ask my support team</Link>;

  return (
    <>
      <PageHeader title="Find Support" description="Choose the kind of support you are looking for. You can explore at your own pace." />
      <div className="ws-page">
        <section className="pd-panel">
          <div className="pd-panel-head"><h2>What are you looking for?</h2></div>
          <div className="p-6">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              {TOPICS.map((x) => (
                <button key={x.id} type="button" aria-pressed={topic === x.id} onClick={() => setTopic(x.id)}
                  className={`rounded-xl border p-4 text-left ${topic === x.id ? "border-[#c91355] bg-[#fff0f5]" : "border-[#e4e6ed] bg-white"}`}>
                  <strong className="block text-sm text-[#17181d]">{x.title}</strong>
                  <span className="mt-1 block text-xs text-[#69707e]">{x.description}</span>
                </button>
              ))}
            </div>
            <div className="mt-5 rounded-xl border border-[#e4e6ed] p-4">
              <h3 className="m-0 text-base font-extrabold text-[#17181d]">{t.title}</h3>
              <p className="m-0 mt-1 text-sm text-[#555a68]">{EXPLANATION[t.id]}</p>
              <div className="pd-buttons mt-3">
                {t.id === "sda" && <><p className="m-0 w-full text-sm text-[#555a68]">To explore SDA options, ask your support coordinator or NDIS contact for help.</p><Link href="/participant/support-team" className="pd-btn pd-btn-sm">My support team</Link><Link href="/help-safety" className="pd-btn pd-btn-sm">Help & safety</Link></>}
                {(t.id === "sil" || t.id === "respite") && <>{post("Post a worker support request")}{team}</>}
                {t.id === "other" && <>{post("Post a support request")}{team}</>}
                {t.id === "everyday" && <><p className="m-0 w-full text-sm text-[#555a68]">Explore the profiles below.</p>{post("Post a support request", false)}</>}
              </div>
            </div>
          </div>
        </section>

        <details className="pd-panel pd-panel-pad">
          <summary className="cursor-pointer text-base font-extrabold text-[#17181d]">Not sure about your funding?</summary>
          <p className="m-0 mt-2 text-sm text-[#555a68]">You can explore even if you are unsure. Different supports have different funding and provider requirements. Check your plan and ask your support coordinator, plan manager or NDIS contact.</p>
        </details>

        <section className="pd-panel">
          <div className="pd-panel-head"><h2>Explore workers &amp; providers</h2><Link href="/saved-professionals" className="text-sm font-semibold text-[#c91355]">Saved profiles</Link></div>
          <div className="p-6">
            <div className="mb-4 grid gap-x-4 sm:grid-cols-2" style={{ maxWidth: 560 }}>
              <label className="pd-form-field">Who would you like to see?
                <select value={type} onChange={(e) => setType(e.target.value)}>{TYPES.map(([l, v]) => <option key={v} value={v}>{l}</option>)}</select>
              </label>
              <label className="pd-form-field">Support needed
                <select value={service} onChange={(e) => setService(e.target.value)}>{SERVICES.map(([l, v]) => <option key={l} value={v}>{l}</option>)}</select>
              </label>
            </div>
            {msg && <p className="mb-3 text-sm text-emerald-700">{msg}</p>}
            {people === null ? <div className="pd-quiet-empty">Loading…</div> : people.length === 0 ? (
              <div className="pd-empty"><h3>No profiles match</h3><p>Try another support type or choose All.</p></div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {people.map((p) => {
                  const name = p.kind === "PROVIDER" ? p.businessName || p.user.name : p.user.name;
                  const services = (p.kind === "PROVIDER" ? p.coreServices : p.servicesOffered) ?? [];
                  const available = p.kind === "PROVIDER" ? p.currentCapacityStatus !== "FULL" : !!p.isAvailableNow;
                  return (
                    <article key={p.userId} className="rounded-xl border border-[#e4e6ed] p-4">
                      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#fff0f5] font-bold text-[#c91355]">{name[0]}</span>
                      <h3 className="m-0 mt-2 text-[15px] font-bold text-[#17181d]">{name}</h3>
                      <p className="m-0 text-xs text-[#69707e]">{p.kind === "PROVIDER" ? "Provider" : "Support Worker"}{services.length ? ` · ${services.map((s) => SERVICE_LABEL[s] ?? s.replace(/_/g, " ").toLowerCase()).join(" · ")}` : ""}</p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <span className={`pd-badge ${p.documentStatus === "COMPLETE" ? "pd-badge-green" : ""}`}>{p.documentStatus === "COMPLETE" ? "Documents submitted" : "Documents not submitted"}</span>
                        <span className={`pd-badge ${available ? "pd-badge-routine" : ""}`}>{available ? "Availability to discuss" : "Not currently available"}</span>
                      </div>
                      <p className="m-0 mt-2 text-xs text-[#69707e]">Confirm services, suitability and availability before agreeing support.</p>
                      <div className="pd-buttons mt-3">
                        <button type="button" className="pd-btn pd-btn-sm" onClick={() => save(p.userId)}>{saved.includes(p.userId) ? "Saved ✓" : "Save profile"}</button>
                        <Link href="/jobs/post" className="pd-btn pd-btn-sm pd-btn-primary">Start support request</Link>
                        {p.kind !== "PROVIDER" && <WorkerChecksButton name={name} documents={p.documentStatus === "COMPLETE" ? "Documents submitted" : "Documents incomplete"} />}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
