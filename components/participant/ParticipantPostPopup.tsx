"use client";

// Participant demo: "Post support request" opens as a popup over the current page. Any link to /jobs/post (menu,
// dashboard, lists, "Continue draft", "Book again / Repost") opens it. Opening the address directly still shows the page.
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { ParticipantPostWizard } from "@/components/participant/ParticipantPostWizard";

export function ParticipantPostPopup() {
  const pathname = usePathname();
  const [query, setQuery] = useState<string | null>(null);

  useEffect(() => {
    // Capture phase, so the link's own navigation sees the click as already handled.
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || window.location.pathname === "/jobs/post") return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname !== "/jobs/post") return;
      e.preventDefault();
      setQuery(url.search);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  useEffect(() => { setQuery(null); }, [pathname]);

  return query === null ? null : <ParticipantPostWizard query={query} onClose={() => setQuery(null)} />;
}
