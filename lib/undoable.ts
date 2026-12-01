// Demo "10-second Undo" for offer actions. The action is held for 10 seconds and only then sent, so Undo never has
// to reverse anything: no booking, offer or notification exists yet. Leaving the page inside the window asks first.

export const UNDONE_MESSAGE = "Action undone. No booking or offer remains from that action.";
const SECONDS = 10;

export function undoable<T>(send: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    document.getElementById("flow-undo")?.dispatchEvent(new Event("flush")); // one pending action at a time
    const toast = document.createElement("div");
    toast.id = "flow-undo";
    toast.setAttribute("role", "status");
    toast.className = "fixed bottom-5 left-1/2 z-[2000] flex -translate-x-1/2 items-center gap-3 rounded-xl bg-[#17181d] px-4 py-3 text-sm font-semibold text-white shadow-xl";
    const text = document.createElement("span");
    text.textContent = "Offer action recorded.";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "rounded-lg bg-white px-3 py-2 text-sm font-bold text-[#17181d]";
    toast.append(text, button);

    let left = SECONDS;
    const label = () => { button.textContent = `Undo ${left}s`; };
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    const finish = () => { clearInterval(timer); window.removeEventListener("beforeunload", warn); toast.remove(); };
    const commit = () => { finish(); send().then(resolve, reject); };
    const timer = setInterval(() => { left -= 1; if (left <= 0) commit(); else label(); }, 1000);

    button.addEventListener("click", () => { finish(); reject(new Error(UNDONE_MESSAGE)); });
    toast.addEventListener("flush", commit);
    window.addEventListener("beforeunload", warn);
    label();
    document.body.append(toast);
  });
}
