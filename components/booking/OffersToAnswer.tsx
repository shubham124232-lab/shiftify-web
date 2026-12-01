"use client";

// "Offers to answer" (Support Worker dashboard, client guides 18 Nov 2026): every live offer addressed to this worker with
// tasks, timing, rate, deadline and one-tap Accept / Decline. Accepting confirms the booking, costs no action and still
// cannot bypass missing checks or a clash (the server rechecks both).
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CalendarDays, MapPin } from "lucide-react";
import { api } from "@/lib/api";
import { RespondByWithHelp } from "./RespondBy";
import { UndoBar } from "./UndoBar";
import { shiftText } from "@/lib/schedule";

interface Offer {
  id: string; title: string | null; suburb: string; state: string; from: string; scheduledStartAt: string; scheduledEndAt: string | null;
  totalHours: number | null; budgetPerHour: number | null; respondBy: string | null; selectedTasks?: unknown;
}

function tasksOf(t: unknown): string[] {
  const cats = (t as { categories?: { tasks?: string[] }[] } | null)?.categories ?? [];
  return cats.flatMap((c) => c.tasks ?? []).slice(0, 4);
}

export function OffersToAnswer() {
  const [offers, setOffers] = useState<Offer[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [accepted, setAccepted] = useState<string | null>(null);
  const [ack, setAck] = useState<Record<string, boolean>>({});

  const load = useCallback(() => {
    api.get<{ offers: Offer[] }>("/jobs/my-offers").then((r) => setOffers(r.offers ?? [])).catch(() => setOffers([]));
  }, []);
  useEffect(() => { load(); }, [load]);

  async function act(o: Offer, path: "confirm-assignment" | "decline-offer") {
    setBusy(o.id + path); setError(null);
    try {
      await api.patch(`/jobs/${o.id}/${path}`, {});
      if (path === "confirm-assignment") setAccepted(o.id);
      load();
    } catch (e) { setError(e instanceof Error ? e.message : "That didn't work."); }
    finally { setBusy(null); }
  }

  if (offers === null) return null;
  return (
    <section className="pd-panel" aria-labelledby="offers-to-answer">
      <div className="pd-panel-head"><h2 id="offers-to-answer">Offers to answer</h2><span className="pd-small pd-muted">{offers.length}</span></div>
      {accepted && (
        <div className="px-5 pt-3">
          <UndoBar message="Booking confirmed." endpoint={`/jobs/${accepted}/undo-accept`} onDone={() => setAccepted(null)} onUndone={() => { setAccepted(null); load(); }} />
        </div>
      )}
      {error && <p role="alert" className="m-0 px-5 pt-3 text-sm text-red-700">{error}</p>}
      {offers.length === 0 ? (
        <p className="pd-quiet-empty m-0">No offers need a response.</p>
      ) : (
        <div style={{ padding: "8px 0" }}>
          {offers.map((o) => {
            const tasks = tasksOf(o.selectedTasks);
            return (
              <article key={o.id} className="pd-request-row" style={{ alignItems: "flex-start" }}>
                <div>
                  <div className="pd-row-title"><strong>{o.title ?? "Support offer"}</strong></div>
                  <div className="pd-row-meta">
                    <span>From {o.from}</span>
                    <span><CalendarDays />{shiftText(o.scheduledStartAt, new Date(o.scheduledStartAt).toLocaleString("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }))}{o.totalHours ? ` · ${o.totalHours} h` : ""}</span>
                    <span><MapPin />{o.suburb}, {o.state}</span>
                    <span>{o.budgetPerHour ? `$${o.budgetPerHour}/hr` : "Rate as agreed"}</span>
                  </div>
                  <div className="mt-2"><RespondByWithHelp deadline={o.respondBy} /></div>
                  <details className="mt-2 text-sm text-[#525766]">
                    <summary className="cursor-pointer font-semibold text-[#17181d]">Review tasks, safety and terms</summary>
                    {tasks.length > 0 && <p className="m-0 mt-1">Tasks: {tasks.join(", ")}</p>}
                    <p className="m-0 mt-1">Safety details and the exact address are released after you accept.</p>
                    <p className="m-0 mt-1">Travel and cancellation terms must be agreed directly with the initiator.</p>
                  </details>
                  <label className="mt-2 flex min-h-[44px] items-start gap-2.5 text-[15px] text-[#17181d]">
                    <input type="checkbox" className="mt-1 h-5 w-5" checked={!!ack[o.id]} onChange={(e) => setAck({ ...ack, [o.id]: e.target.checked })} />
                    <span>I have reviewed and accept the agreed support terms. Accepting uses no action or fee.</span>
                  </label>
                </div>
                <div className="pd-row-end">
                  <div className="pd-buttons">
                    <button type="button" className="pd-btn pd-btn-primary" disabled={!ack[o.id] || busy !== null} onClick={() => void act(o, "confirm-assignment")}>
                      {busy === o.id + "confirm-assignment" ? "Accepting…" : "Accept offer"}
                    </button>
                    <button type="button" className="pd-btn" disabled={busy !== null} onClick={() => void act(o, "decline-offer")}>Decline</button>
                    <Link href={`/jobs/${o.id}`} className="pd-btn">Full offer</Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
