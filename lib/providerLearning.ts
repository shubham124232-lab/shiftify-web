// Session-scoped "Smart matching and learning" state for the Provider dashboard (client demo, Settings panel).
// Mirrors the demo: feedback signals and hidden suggestions live for the browser session only; clearing them never
// touches posts or responses. Server-side ranking is not changed by these signals.
const KEY = "shiftify.providerLearning";

export interface ProviderLearning { enabled: boolean; events: { id: string; kind: "useful" | "notRelevant" }[]; hidden: string[] }

const DEFAULT: ProviderLearning = { enabled: true, events: [], hidden: [] };

export function readLearning(): ProviderLearning {
  if (typeof window === "undefined") return DEFAULT;
  try { return { ...DEFAULT, ...(JSON.parse(window.sessionStorage.getItem(KEY) || "{}") as Partial<ProviderLearning>) }; } catch { return DEFAULT; }
}

export function writeLearning(next: ProviderLearning): ProviderLearning {
  if (typeof window !== "undefined") window.sessionStorage.setItem(KEY, JSON.stringify(next));
  return next;
}

export function recordMatchFeedback(id: string, kind: "useful" | "notRelevant"): ProviderLearning {
  const cur = readLearning();
  if (!cur.enabled) return cur;
  return writeLearning({ ...cur, events: [...cur.events, { id, kind }], hidden: kind === "notRelevant" ? [...new Set([...cur.hidden, id])] : cur.hidden });
}
