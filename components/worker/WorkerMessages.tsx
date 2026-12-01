"use client";

// Support Worker demo "Messages": conversations beside the open thread. The thread shows who and where, the messages,
// a message box, and Meet-and-greet, Send availability and Report / block.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { PageHeader } from "@/components/dashboard/page-header";
import { JOB_CATEGORIES } from "@/lib/constants/categories";
import { CallPermissionDialog } from "@/components/shared/CallPermissionDialog";

interface Thread { id: string; title: string; category: string; suburb: string; postedByRoleLabel?: string; unreadCount?: number }
interface Message { id: string; senderId: string; senderName: string; body: string; createdAt: string }
interface Schedule { days?: string | null; timeBlock?: string | null; status: string }

export function WorkerMessages() {
  const { user } = useAuth();
  const [threads, setThreads] = useState<Thread[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [phone, setPhone] = useState<string | null>(null);
  const [calling, setCalling] = useState(false);

  useEffect(() => {
    api.get<{ threads: Thread[] }>("/jobs/messages/threads").then((r) => {
      const list = r.threads ?? [];
      setThreads(list);
      const want = new URLSearchParams(window.location.search).get("job");
      setOpen(want ?? list[0]?.id ?? null);
    }).catch(() => setThreads([]));
  }, []);
  const loadThread = useCallback((id: string) => {
    api.get<{ messages: Message[] }>(`/jobs/${id}/messages`).then((r) => setMessages(r.messages ?? [])).catch(() => setMessages([]));
    api.patch(`/jobs/${id}/messages/read`, {}).catch(() => {});
  }, []);
  useEffect(() => { if (open) loadThread(open); }, [open, loadThread]);
  // The server sends a number only when the poster allowed phone sharing with this connection.
  useEffect(() => {
    setPhone(null); setCalling(false);
    if (!open) return;
    let stale = false;
    api.get<{ job: { posterPhone?: string | null } }>(`/jobs/${open}`).then((r) => { if (!stale) setPhone(r.job.posterPhone ?? null); }).catch(() => {});
    return () => { stale = true; };
  }, [open]);

  async function send(body: string, done = "Message sent.") {
    if (!open || !body.trim()) return;
    setBusy(true); setMsg(null);
    try { await api.post(`/jobs/${open}/messages`, { body: body.trim() }); setText(""); setMsg(done); loadThread(open); }
    catch (e) { setMsg(e instanceof Error ? e.message : "Could not send"); }
    finally { setBusy(false); }
  }
  async function sendAvailability() {
    const r = await api.get<{ listings: Schedule[] }>("/availability-listings/mine").catch(() => ({ listings: [] as Schedule[] }));
    const text = (r.listings ?? []).filter((l) => l.status === "ACTIVE").map((l) => [l.days, l.timeBlock].filter(Boolean).join(" ")).filter(Boolean).join("; ");
    await send(`My availability: ${text || "Availability to discuss"}`, "Availability sent.");
  }

  const t = threads?.find((x) => x.id === open) ?? null;
  return (
    <>
      <PageHeader title="Messages" description="Conversations stay attached to the relevant request or support." />
      <div className="ws-page">
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <section className="pd-panel">
            <div className="pd-panel-head"><h2>Conversations</h2></div>
            {threads === null ? <div className="pd-quiet-empty">Loading…</div> : threads.length === 0 ? <div className="p-5"><p className="pd-info-banner m-0">Your conversations will appear here.</p></div> : (
              <div style={{ padding: "8px 0" }}>{threads.map((x) => (
                <article key={x.id} className={`pd-request-row ${x.id === open ? "bg-[#fff8fb]" : ""}`}>
                  <div><strong className="text-[15px] text-[#17181d]">{JOB_CATEGORIES.find((c) => c.value === x.category)?.label ?? x.title}</strong><p className="m-0 text-sm text-[#555a68]">{x.postedByRoleLabel ?? "Poster"}{x.unreadCount ? ` · ${x.unreadCount} new` : ""}</p></div>
                  <div className="pd-row-end"><button type="button" className="pd-btn pd-btn-sm" onClick={() => setOpen(x.id)}>Open</button></div>
                </article>
              ))}</div>
            )}
          </section>
          {t && (
            <section className="pd-panel">
              <div className="pd-panel-head"><h2>{JOB_CATEGORIES.find((c) => c.value === t.category)?.label ?? t.title}</h2></div>
              <div className="p-5">
                <p className="m-0 mb-3 text-xs text-[#69707e]">{t.postedByRoleLabel ?? "Poster"} · {t.suburb} · {phone ? "Phone sharing permitted after connection" : "In-app messages only"}</p>
                <div className="mb-4 max-h-[360px] space-y-2 overflow-y-auto">{messages.length === 0 ? <p className="m-0 text-sm text-[#69707e]">No messages yet.</p> : messages.map((m) => (
                  <div key={m.id} className={`max-w-[80%] rounded-lg px-3 py-2 text-sm ${m.senderId === user?.id ? "ml-auto bg-[#fff0f5]" : "bg-[#f5f6f9]"}`}>{m.body}<small className="mt-1 block text-[11px] text-[#69707e]">{m.senderName} · {new Date(m.createdAt).toLocaleString("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</small></div>
                ))}</div>
                <form onSubmit={(e) => { e.preventDefault(); void send(text); }}>
                  <label className="pd-form-field">Message *<textarea required rows={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} /></label>
                  <button className="pd-btn pd-btn-primary" disabled={busy}>{busy ? "Sending…" : "Send message"}</button>
                </form>
                {msg && <p className="m-0 mt-2 text-sm text-[#555a68]">{msg}</p>}
                <div className="pd-buttons mt-4">
                  <Link href={`/jobs/${t.id}?meet=1`} className="pd-btn">Meet-and-greet</Link>
                  <button type="button" className="pd-btn" disabled={busy} onClick={sendAvailability}>Send availability</button>
                  {phone && <button type="button" className="pd-btn" onClick={() => setCalling(true)}>Call</button>}
                  <Link href="/help-safety" className="pd-btn">Report / block</Link>
                </div>
              </div>
            </section>
          )}
        </div>
      </div>
      {calling && phone && <CallPermissionDialog phone={phone} onClose={() => setCalling(false)} />}
    </>
  );
}
