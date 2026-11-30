"use client";

// Easy read (client demos, 18 Nov 2026): larger text, more spacing and bigger buttons. Remembered in this browser.
import { useEffect, useState } from "react";

const KEY = "shiftify.easyRead";

export function applyStoredEasyRead() {
  try { document.documentElement.classList.toggle("easy-read", localStorage.getItem(KEY) === "1"); } catch { /* storage unavailable */ }
}

export function EasyReadToggle({ className = "" }: { className?: string }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    try { setOn(localStorage.getItem(KEY) === "1"); } catch { /* storage unavailable */ }
    // Keep every toggle on the page in step.
    const sync = () => setOn(document.documentElement.classList.contains("easy-read"));
    window.addEventListener("shiftify:easyread", sync);
    return () => window.removeEventListener("shiftify:easyread", sync);
  }, []);
  function toggle() {
    const next = !on;
    setOn(next);
    try { localStorage.setItem(KEY, next ? "1" : "0"); } catch { /* storage unavailable */ }
    document.documentElement.classList.toggle("easy-read", next);
    window.dispatchEvent(new Event("shiftify:easyread"));
  }
  return (
    <button type="button" onClick={toggle} aria-pressed={on}
      className={`inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-lg border px-3.5 text-[15px] font-semibold ${on ? "border-[#c91355] bg-[#fff0f5] text-[#c91355]" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"} ${className}`}>
      <span aria-hidden="true">Aa</span>{on ? "Easy read on" : "Easy read"}
    </button>
  );
}

/** Mount once in the app shell so the saved choice applies on every page. */
export function EasyReadBoot() {
  useEffect(() => { applyStoredEasyRead(); }, []);
  return null;
}
