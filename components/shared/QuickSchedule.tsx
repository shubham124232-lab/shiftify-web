"use client";

// Demo "Quick schedule" buttons shown beside a start and finish: a day button moves the start and keeps the length;
// an hours button keeps the start and changes the length. Values are datetime-local strings.
const pad = (n: number) => String(n).padStart(2, "0");
const toInput = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const HOUR = 3_600_000;

export function quickRange(choice: "today" | "tomorrow" | "weekend" | number, start: string, end: string, now = new Date()): { start: string; end: string } {
  const current = start && end ? (new Date(end).getTime() - new Date(start).getTime()) / HOUR : 0;
  const hours = typeof choice === "number" ? choice : current > 0 ? Math.max(1, current) : 4;
  const soon = new Date(now.getTime() + 2 * HOUR);
  let from = start && new Date(start) > now ? new Date(start) : soon;
  if (choice === "today") from = soon;
  if (choice === "tomorrow") { from = new Date(now); from.setDate(from.getDate() + 1); from.setHours(9, 0, 0, 0); }
  if (choice === "weekend") {
    from = new Date(now); from.setDate(from.getDate() + ((6 - from.getDay() + 7) % 7)); from.setHours(9, 0, 0, 0);
    if (from <= now) from.setDate(from.getDate() + 7);
  }
  return { start: toInput(from), end: toInput(new Date(from.getTime() + hours * HOUR)) };
}

export function QuickSchedule({ start, end, onPick }: { start: string; end: string; onPick: (v: { start: string; end: string }) => void }) {
  const button = (text: string, choice: Parameters<typeof quickRange>[0]) => (
    <button key={text} type="button" className="pd-btn pd-btn-sm" onClick={() => onPick(quickRange(choice, start, end))}>{text}</button>
  );
  return (
    <div className="mb-3">
      <p className="m-0 mb-1.5 text-sm font-semibold text-[#17181d]">Quick schedule</p>
      <div className="pd-buttons">
        {button("Today", "today")}{button("Tomorrow", "tomorrow")}{button("This weekend", "weekend")}
        {[2, 4, 8].map((h) => button(`${h}h`, h))}
      </div>
    </div>
  );
}
