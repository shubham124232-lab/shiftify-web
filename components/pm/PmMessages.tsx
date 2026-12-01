"use client";

// Plan Manager demo "Messages": case-linked professional conversations in a split view (thread list | chat with a
// Referral link and a one-line compose box).
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { PageHeader } from "@/components/dashboard/page-header";
import { inScope, usePmScope } from "@/components/pm/PmParticipantSwitcher";

interface Thread { id: string; title: string; suburb: string; unreadCount?: number; lastMessage?: { body?: string } | null; counterpartName?: string | null; forParticipantUserId?: string | null }
interface Message { id: string; senderId: string; senderName: string; body: string; createdAt: string }

export function PmMessages() {
  const { user } = useAuth();
  const [scope] = usePmScope();
  const [threads, setThreads] = useState<Thread[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get<{ threads: Thread[] }>("/jobs/messages/threads").then((r) => {
      const list = r.threads ?? []; setThreads(list);
      setOpen(new URLSearchParams(window.location.search).get("job") ?? list[0]?.id ?? null);
    }).catch(() => setThreads([]));
  }, []);
  const loadThread = useCallback((id: string) => {
    api.get<{ messages: Message[] }>(`/jobs/${id}/messages`).then((r) => setMessages(r.messages ?? [])).catch(() => setMessages([]));
    api.patch(`/jobs/${id}/messages/read`, {}).catch(() => {});
  }, []);
  useEffect(() => { if (open) loadThread(open); }, [open, loadThread]);

  async function send() {
    if (!open || !text.trim()) return;
    setBusy(true); setErr(null);
    try { await api.post(`/jobs/${open}/messages`, { body: text.trim() }); setText(""); loadThread(open); }
    catch (e) { setErr(e instanceof Error ? e.message : "Could not send"); }
    finally { setBusy(false); }
  }
  const shown = threads?.filter((x) => inScope(scope, x.forParticipantUserId)) ?? null;
  // A conversation outside the participant view closes; the first one in view opens instead.
  const t = shown?.find((x) => x.id === open) ?? null;
  useEffect(() => { if (shown?.length && !t) setOpen(shown[0].id); }, [shown, t]);
  return (
    <>
      <PageHeader title="Messages" description="Case-linked professional conversations and administrative follow-up." />
      <div className="ws-page">
        <section className="pd-panel grid min-h-[460px] lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <div className="border-b border-[#eef0f4] lg:border-b-0 lg:border-r">
            {shown === null ? <div className="pd-quiet-empty">Loading…</div> : shown.length === 0 ? <div className="pd-quiet-empty">Nothing to show yet.</div> : shown.map((x) => (
              <button key={x.id} type="button" onClick={() => setOpen(x.id)} className={`block w-full border-b border-[#eef0f4] px-4 py-3 text-left ${x.id === open ? "bg-[#fff0f5]" : "bg-white hover:bg-[#fafbfc]"}`}>
                <strong className="block text-sm text-[#17181d]">{x.counterpartName || x.title}</strong>
                <small className="block text-xs text-[#69707e]">{x.title}</small>
                {x.lastMessage?.body && <small className="block truncate text-xs text-[#69707e]">{x.lastMessage.body}</small>}
              </button>
            ))}
          </div>
          <div className="flex flex-col">
            {t ? (
              <>
                <div className="pd-panel-head"><h2>{t.counterpartName || t.title}</h2><Link href={`/pm/referrals/${t.id}`} className="pd-btn pd-btn-sm">Referral</Link></div>
                <div className="flex-1 space-y-2 overflow-y-auto px-5 pb-4" style={{ maxHeight: 380 }}>
                  {messages.map((m) => <div key={m.id} className={`max-w-[80%] rounded-lg px-3 py-2 text-sm ${m.senderId === user?.id ? "ml-auto bg-[#fff0f5]" : "bg-[#f5f6f9]"}`}>{m.body}</div>)}
                </div>
                {err && <p className="mx-5 mb-2 text-sm text-red-700">{err}</p>}
                <form className="flex gap-2 border-t border-[#eef0f4] p-4" onSubmit={(e) => { e.preventDefault(); void send(); }}>
                  <input className="flex-1 rounded-md border border-[#d9dce4] px-3 py-2 text-sm" required maxLength={2000} placeholder="Write a message" aria-label="Message" value={text} onChange={(e) => setText(e.target.value)} />
                  <button className="pd-btn pd-btn-primary" disabled={busy}>Send</button>
                </form>
              </>
            ) : <div className="pd-quiet-empty">Choose a response or an accepted invitation to start a conversation.</div>}
          </div>
        </section>
      </div>
    </>
  );
}
