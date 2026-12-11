"use client";

// Support Worker demo Availability: "My Schedule" (Available Now summary and schedules with Edit, Pause, Duplicate,
// Archive), "Create / Edit schedule" and "Available Now". Both are included in Basic.
import { TermHelp } from "@/components/shared/TermHelp";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/dashboard/page-header";
import { useWorkerAccess } from "@/components/worker/WorkerAccess";
import { JOB_CATEGORIES } from "@/lib/constants/categories";

interface Schedule {
  id: string; listingType: string; days?: string | null; timeBlock?: string | null; suburb?: string | null; travelRadiusKm?: number | null;
  audience?: string | null; expiryMode?: string | null; rateDisplay?: string | null; expiresAt?: string | null; status: string; services: string[];
}
interface WorkerProfile { suburb?: string | null; travelRadiusKm?: number | null; servicesOffered?: string[] | null; isAvailableNow?: boolean; availableNowUntil?: string | null; availableNowSettings?: Record<string, unknown> | null }

const TYPES: [string, string][] = [["SPECIFIC_DATE", "Specific date"], ["WEEKLY", "Weekly recurring"], ["FORTNIGHTLY", "Fortnightly"], ["DATE_RANGE", "Date range"], ["ONGOING", "Ongoing"], ["WEEKEND", "Weekend"], ["OVERNIGHT", "Overnight"], ["TEMPORARY_COVER", "Temporary cover"], ["BACKUP", "Backup"]];
const AUDIENCE: [string, string][] = [["", "All eligible users"], ["PARTICIPANTS", "Participants"], ["COORDINATORS", "Support Coordinators"], ["PROVIDERS", "Providers"]];
const EXPIRY: [string, string][] = [["UNTIL_PAUSED", "Until paused"], ["PAUSE_WHEN_BOOKED", "Pause when booked"], ["SELECTED_DATE", "Selected date"]];
const RATE: [string, string][] = [["SAVED", "Saved profile rate"], ["DISCUSS", "Discuss per request"], ["RANGE", "Show rate range"]];
const STATUS: Record<string, string> = { ACTIVE: "Active", PAUSED: "Paused", DRAFT: "Draft", EXPIRED: "Expired", ARCHIVED: "Archived" };
const lbl = (list: [string, string][], v?: string | null) => list.find(([k]) => k === (v ?? ""))?.[1] ?? v ?? "";
const svc = (v: string) => JOB_CATEGORIES.find((c) => c.value === v)?.label ?? v;
const until = (iso?: string | null) => (iso ? new Date(iso).toLocaleString("en-AU", { weekday: "short", hour: "numeric", minute: "2-digit" }) : "");

function useWorkerProfile() {
  const [p, setP] = useState<WorkerProfile | null>(null);
  const load = () => api.get<{ user: { workerProfile?: WorkerProfile | null } }>("/users/me").then(({ user }) => setP(user.workerProfile ?? {})).catch(() => setP({}));
  useEffect(() => { void load(); }, []);
  return { p, reload: load };
}

function BasicGate({ what }: { what: string }) {
  return (
    <section className="pd-panel pd-panel-pad">
      <h2 className="m-0 text-base font-semibold">Included in Basic</h2>
      <p className="m-0 mt-1 text-sm text-[#555a68]">{what} is included in Basic with no separate add-on.</p>
      <Link href="/subscription" className="pd-btn pd-btn-primary mt-3">View membership</Link>
    </section>
  );
}

// ── My Schedule ──────────────────────────────────────────────────────────────
export function WorkerScheduleList() {
  const { p } = useWorkerProfile();
  const [rows, setRows] = useState<Schedule[] | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const load = () => api.get<{ listings: Schedule[] }>("/availability-listings/mine").then((r) => setRows((r.listings ?? []).filter((l) => l.status !== "ARCHIVED"))).catch(() => setRows([]));
  useEffect(() => { void load(); }, []);
  async function act(fn: () => Promise<unknown>, text: string) {
    setMsg(null);
    try { await fn(); setMsg({ ok: true, text }); await load(); } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "That didn't work" }); }
  }
  async function duplicate(s: Schedule) {
    const created = await api.post<{ listing: { id: string } }>("/availability-listings", {
      listingType: s.listingType, services: s.services, suburb: s.suburb ?? undefined, travelRadiusKm: s.travelRadiusKm ?? undefined,
      days: s.days ?? undefined, timeBlock: s.timeBlock ?? undefined, audience: s.audience ?? null, expiryMode: s.expiryMode ?? undefined, rateDisplay: s.rateDisplay ?? undefined,
    });
    await api.patch(`/availability-listings/${created.listing.id}`, { status: "DRAFT" });
  }
  const now = !!p?.isAvailableNow;
  return (
    <>
      <PageHeader title="My Schedule" description="Set the days and times you can work. Included in Basic." actions={<Link href="/worker/schedule/new" className="pd-btn pd-btn-primary">Create schedule</Link>} />
      <div className="ws-page">
        {msg && <p className={`mb-4 rounded-md border px-4 py-3 text-sm ${msg.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-700"}`}>{msg.text}</p>}
        <section className="pd-panel pd-panel-pad">
          <h2 className="m-0 mb-2 text-base font-semibold">Available Now</h2>
          <span className={`pd-badge ${now ? "pd-badge-green" : ""}`}>{now ? `On until ${until(p?.availableNowUntil)}` : "Off"}</span>
          <p className="m-0 mt-2 text-sm text-[#69707e]">Immediate availability expires at the chosen time.</p>
          <Link href="/worker/available-now" className="pd-btn pd-btn-sm mt-3">Manage</Link>
        </section>
        <section className="pd-panel">
          <div className="pd-panel-head"><h2>Your schedules</h2></div>
          {rows === null ? <div className="pd-quiet-empty">Loading…</div> : rows.length === 0 ? <div className="pd-quiet-empty">No availability schedules yet.</div> : (
            <div style={{ padding: "8px 0" }}>{rows.map((s) => (
              <article key={s.id} className="pd-request-row">
                <div><span className={`pd-badge ${s.status === "ACTIVE" ? "pd-badge-green" : ""}`}>{STATUS[s.status] ?? s.status}</span>
                  <strong className="mt-1 block text-[15px] text-[#17181d]">{lbl(TYPES, s.listingType)}</strong>
                  <p className="m-0 text-sm text-[#555a68]">{[s.days, s.timeBlock, [s.suburb, s.travelRadiusKm ? `${s.travelRadiusKm} km` : null].filter(Boolean).join(" · ")].filter(Boolean).join(" · ")}</p></div>
                <div className="pd-row-end"><div className="pd-buttons">
                  <Link href={`/worker/schedule/new?id=${s.id}`} className="pd-btn pd-btn-sm">Edit</Link>
                  <button type="button" className="pd-btn pd-btn-sm" onClick={() => act(() => api.patch(`/availability-listings/${s.id}`, { status: s.status === "PAUSED" ? "ACTIVE" : "PAUSED" }), s.status === "PAUSED" ? "Schedule resumed." : "Schedule paused.")}>{s.status === "PAUSED" ? "Resume" : "Pause"}</button>
                  <button type="button" className="pd-btn pd-btn-sm" onClick={() => act(() => duplicate(s), "Schedule duplicated as a draft.")}>Duplicate</button>
                  <button type="button" className="pd-btn pd-btn-sm" onClick={() => act(() => api.patch(`/availability-listings/${s.id}`, { status: "ARCHIVED" }), "Schedule archived.")}>Archive</button>
                </div></div>
              </article>
            ))}</div>
          )}
        </section>
      </div>
    </>
  );
}

// ── Create / Edit schedule ───────────────────────────────────────────────────
export function WorkerScheduleForm() {
  const router = useRouter();
  const { basic, loading } = useWorkerAccess();
  const { p } = useWorkerProfile();
  const [editId, setEditId] = useState<string | null>(null);
  const [f, setF] = useState({ listingType: "WEEKLY", days: "Monday, Wednesday", timeBlock: "09:00–17:00", suburb: "", radius: "", audience: "", expiryMode: "UNTIL_PAUSED", date: "", rateDisplay: "SAVED" });
  const [ack, setAck] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (p && !f.suburb) setF((x) => ({ ...x, suburb: p.suburb ?? "", radius: p.travelRadiusKm ? String(p.travelRadiusKm) : "" }));
  }, [p]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("id");
    if (!id) return;
    setEditId(id);
    api.get<{ listings: Schedule[] }>("/availability-listings/mine").then((r) => {
      const s = (r.listings ?? []).find((x) => x.id === id);
      if (s) setF({ listingType: s.listingType, days: s.days ?? "", timeBlock: s.timeBlock ?? "", suburb: s.suburb ?? "", radius: s.travelRadiusKm ? String(s.travelRadiusKm) : "",
        audience: s.audience ?? "", expiryMode: s.expiryMode ?? "UNTIL_PAUSED", date: s.expiresAt ? s.expiresAt.slice(0, 10) : "", rateDisplay: s.rateDisplay ?? "SAVED" });
    }).catch(() => {});
  }, []);

  const services = p?.servicesOffered ?? [];
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (f.expiryMode === "SELECTED_DATE" && !f.date) { setMsg("Choose the expiry date."); return; }
    if (!services.length) { setMsg("Add your services in your profile first."); return; }
    setBusy(true); setMsg(null);
    const body = {
      listingType: f.listingType, services, days: f.days.trim() || undefined, timeBlock: f.timeBlock.trim() || undefined, suburb: f.suburb.trim() || undefined,
      travelRadiusKm: f.radius ? Number(f.radius) : undefined, audience: f.audience || null, expiryMode: f.expiryMode, rateDisplay: f.rateDisplay,
      ...(f.expiryMode === "SELECTED_DATE" ? { expiresAt: new Date(`${f.date}T23:59:00`).toISOString() } : {}),
    };
    try {
      if (editId) await api.patch(`/availability-listings/${editId}`, body); else await api.post("/availability-listings", body);
      router.push("/worker/schedule");
    } catch (err) { setMsg(err instanceof Error ? err.message : "Could not save the schedule"); setBusy(false); }
  }

  if (!loading && !basic) return (<><PageHeader title="My Schedule" description="Publish your working times with Basic." /><div className="ws-page"><BasicGate what="My Schedule and Available Now" /></div></>);
  const sel = (key: keyof typeof f, list: [string, string][]) => <select value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })}>{list.map(([v, l]) => <option key={l} value={v}>{l}</option>)}</select>;
  return (
    <>
      <PageHeader title={editId ? "Edit schedule" : "Create schedule"} description="Saved services, area and rates carry into your availability." />
      <div className="ws-page">
        <section className="pd-panel"><div className="pd-panel-head"><h2>Schedule</h2></div>
          <form className="p-6" onSubmit={save}>
            <div className="grid gap-x-4 sm:grid-cols-2">
              <label className="pd-form-field">Availability type{sel("listingType", TYPES)}</label>
              <label className="pd-form-field">Days / dates<input required value={f.days} onChange={(e) => setF({ ...f, days: e.target.value })} /></label>
              <label className="pd-form-field">Time block<input required value={f.timeBlock} onChange={(e) => setF({ ...f, timeBlock: e.target.value })} /></label>
              <label className="pd-form-field">Area / radius<span className="flex gap-2"><input className="flex-1" placeholder="Suburb" value={f.suburb} onChange={(e) => setF({ ...f, suburb: e.target.value })} /><input className="w-24" type="number" min={0} max={200} placeholder="km" value={f.radius} onChange={(e) => setF({ ...f, radius: e.target.value })} /></span></label>
              <label className="pd-form-field">Visibility{sel("audience", AUDIENCE)}</label>
              <label className="pd-form-field">Expiry{sel("expiryMode", EXPIRY)}</label>
              <label className="pd-form-field">Expiry date (if selected)<input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
              <label className="pd-form-field">Rate display{sel("rateDisplay", RATE)}</label>
            </div>
            <p className="pd-info-banner">Services: {services.map(svc).join(", ") || "none yet"}. You can change services in your profile.</p>
            <label className="pd-checkline"><input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />I confirm this availability is accurate.</label>
            {msg && <p className="m-0 my-2 text-sm text-red-700">{msg}</p>}
            <button className="pd-btn pd-btn-primary mt-3" disabled={busy || !ack}>{busy ? "Saving…" : "Save schedule"}</button>
          </form>
        </section>
      </div>
    </>
  );
}

// ── Available Now ────────────────────────────────────────────────────────────
const REQUEST_TYPES: [string, string, string[]][] = [
  ["ALL", "Last Minute, Urgent, Short Notice & Replacement", ["LAST_MINUTE", "URGENT", "SHORT_NOTICE", "REPLACEMENT"]],
  ["FAST", "Last Minute & Urgent", ["LAST_MINUTE", "URGENT"]],
  ["SHORT", "Short Notice & Replacement", ["SHORT_NOTICE", "REPLACEMENT"]],
];
const localNow = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

export function WorkerAvailableNow() {
  const { basic, loading } = useWorkerAccess();
  const { p, reload } = useWorkerProfile();
  const [editing, setEditing] = useState(false);
  const [f, setF] = useState({ from: localNow(), until: "", area: "", service: "", types: "ALL", alerts: "On" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (p) setF((x) => ({ ...x, area: x.area || [p.suburb, p.travelRadiusKm ? `${p.travelRadiusKm} km` : null].filter(Boolean).join(" · "), service: x.service || (p.servicesOffered?.[0] ?? "") })); }, [p]);

  async function turnOn(e: React.FormEvent) {
    e.preventDefault();
    const from = new Date(f.from), to = new Date(f.until);
    if (!Number.isFinite(from.getTime()) || !Number.isFinite(to.getTime())) { setMsg({ ok: false, text: "Choose valid availability times." }); return; }
    if (from > new Date(Date.now() + 60_000)) { setMsg({ ok: false, text: "Use My Schedule to publish future availability." }); return; }
    if (to <= new Date() || to <= from) { setMsg({ ok: false, text: "Choose an expiry after now and after the start time." }); return; }
    setBusy(true); setMsg(null);
    try {
      await api.patch("/users/me/profile/worker", {
        isAvailableNow: true, availableNowUntil: to.toISOString(),
        availableNowSettings: { ...(p?.availableNowSettings ?? {}), requestTypes: REQUEST_TYPES.find(([k]) => k === f.types)![2], areaMode: "TODAY", suburb: f.area.split(" · ")[0],
          servicesMode: "SELECT", services: f.service ? [f.service] : [], alertsOn: f.alerts === "On", paused: false, startsAt: null },
      });
      setEditing(false); setMsg({ ok: true, text: "Available Now enabled until selected expiry." }); await reload();
    } catch (err) { setMsg({ ok: false, text: err instanceof Error ? err.message : "Could not turn on Available Now" }); }
    finally { setBusy(false); }
  }
  async function turnOff() {
    setBusy(true); setMsg(null);
    try { await api.patch("/users/me/profile/worker", { isAvailableNow: false }); setMsg({ ok: true, text: "Available Now turned off." }); await reload(); }
    catch (err) { setMsg({ ok: false, text: err instanceof Error ? err.message : "Could not turn off" }); }
    finally { setBusy(false); }
  }

  const on = !!p?.isAvailableNow && !editing;
  return (
    <>
      <PageHeader title="Available Now" description="Included in Basic. Turn it on when you can work immediately, then choose when it expires." />
      <div className="ws-page">
        {msg && <p className={`mb-4 rounded-md border px-4 py-3 text-sm ${msg.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-700"}`}>{msg.text}</p>}
        {!loading && !basic ? (
          <section className="pd-panel pd-panel-pad"><h2 className="m-0 text-base font-semibold">Included with Shiftify Basic</h2>
            <p className="m-0 mt-1 text-sm text-[#555a68]">Available Now lets eligible users know you can work immediately. It is included in Basic, with no separate fee or paid ranking.</p>
            <Link href="/subscription" className="pd-btn pd-btn-primary mt-3">View Basic membership</Link></section>
        ) : (
          <section className="pd-panel"><div className="pd-panel-head"><h2>Immediate availability</h2></div>
            {!p ? <div className="pd-quiet-empty">Loading…</div> : on ? (
              <div className="p-6"><span className="pd-badge pd-badge-green">Available Now is ON</span>
                <p className="m-0 mt-2 text-sm">Until {until(p.availableNowUntil)} · {String((p.availableNowSettings as { suburb?: string } | null)?.suburb ?? p.suburb ?? "")}</p>
                <div className="pd-buttons mt-3"><button type="button" className="pd-btn" onClick={() => setEditing(true)}>Edit</button><button type="button" className="pd-btn" style={{ color: "#da2950", borderColor: "#da2950" }} disabled={busy} onClick={turnOff}>Pause / turn off</button></div>
              </div>
            ) : (
              <form className="p-6" onSubmit={turnOn}>
                <div className="grid gap-x-4 sm:grid-cols-2">
                  <label className="pd-form-field">Available from<input type="datetime-local" required value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /></label>
                  <label className="pd-form-field">Available until<input type="datetime-local" required value={f.until} onChange={(e) => setF({ ...f, until: e.target.value })} /></label>
                  <label className="pd-form-field">Area<input required value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })} /></label>
                  <label className="pd-form-field">Services today<select value={f.service} onChange={(e) => setF({ ...f, service: e.target.value })}>{(p.servicesOffered?.length ? p.servicesOffered : JOB_CATEGORIES.map((c) => c.value)).map((s) => <option key={s} value={s}>{svc(s)}</option>)}</select><TermHelp text={`Services today ${(p.servicesOffered?.length ? p.servicesOffered : JOB_CATEGORIES.map((c) => c.value)).map(svc).join(" ")}`} /></label>
                  <label className="pd-form-field">Request types<select value={f.types} onChange={(e) => setF({ ...f, types: e.target.value })}>{REQUEST_TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
                  <label className="pd-form-field">Matching alerts<select value={f.alerts} onChange={(e) => setF({ ...f, alerts: e.target.value })}><option>On</option><option>Off</option></select></label>
                </div>
                <button className="pd-btn pd-btn-primary" disabled={busy}>{busy ? "Saving…" : "Turn on Available Now"}</button>
              </form>
            )}
          </section>
        )}
      </div>
    </>
  );
}
