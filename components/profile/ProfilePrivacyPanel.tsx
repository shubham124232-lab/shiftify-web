"use client";

// Privacy: choose whether people who view your profile from a request see your full
// profile or only basic details (first name and initial, role, suburb, rating).
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

export function ProfilePrivacyPanel() {
  const [hidden, setHidden] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    api.get<{ user: { hideProfileFromPosters?: boolean } }>("/users/me")
      .then((r) => setHidden(!!r.user.hideProfileFromPosters))
      .catch(() => setHidden(false));
  }, []);

  async function change(next: boolean) {
    setBusy(true); setMsg(null);
    try {
      await api.patch("/users/me", { hideProfileFromPosters: next });
      setHidden(next);
      setMsg({ ok: true, text: next ? "Your profile now shows only basic details." : "Your full profile is visible again." });
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not save this setting." }); }
    finally { setBusy(false); }
  }

  return (
    <section className="pd-panel">
      <div className="pd-panel-head"><h2>Profile privacy</h2></div>
      <div className="p-5 text-sm">
        {hidden === null ? <p className="m-0 text-[#69707e]">Loading…</p> : (
          <>
            <label className="flex cursor-pointer items-start gap-3">
              <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#c91355]" checked={hidden} disabled={busy} onChange={(e) => void change(e.target.checked)} />
              <span><strong className="block text-[#17181d]">Show only basic details on my profile</strong>
                <span className="text-[#555a68]">People who open your profile from a request see your first name and initial, role, suburb and rating. Your photo, description and services stay hidden.</span></span>
            </label>
            {msg && <p className={`m-0 mt-3 text-xs ${msg.ok ? "text-emerald-700" : "text-[#b91c1c]"}`}>{msg.text}</p>}
          </>
        )}
      </div>
    </section>
  );
}
