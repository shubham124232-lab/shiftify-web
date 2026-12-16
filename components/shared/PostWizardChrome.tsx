"use client";

// Shared look of the "Post support request" wizards (client design, option 2): a dark header card with the
// four step tiles, white cards for the form sections, and a dark footer bar. Every role that posts a support
// request through a page (Coordinator, Participant) uses these, so the layout stays identical.
import type { ReactNode } from "react";
import Link from "next/link";

export const wizardCardCls = "rounded-[28px] border-[1.5px] border-[#e4e4e4] bg-white p-7 shadow-[0_2px_10px_rgba(0,0,0,.04)]";

export function WizardHeader({ steps, step, onStep, eyebrow, title, subtitle, links = [], note = "Progress saves on each step.", onClose }: {
  steps: string[]; step: number; onStep?: (i: number) => void;
  eyebrow: string; title: string; subtitle: string; links?: { href: string; label: string }[];
  /** Small line under the tiles. */
  note?: string;
  /** Popup only: close button at the top right. */
  onClose?: () => void;
}) {
  return (
    <header className="rounded-[28px] bg-[#373737] px-[34px] pb-7 pt-8 text-white">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="m-0 text-xs font-extrabold uppercase tracking-[0.13em] text-[#fa6e9a]">{eyebrow}</p>
          <h1 className="m-0 mt-3 font-[family-name:var(--font-display)] text-[26px] font-semibold leading-[1.15] tracking-[-0.03em] text-white sm:text-[33.5px]">{title}</h1>
          <p className="m-0 mt-3 text-[15px] text-[#e4e4e4]">{subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          {onClose && <button type="button" onClick={onClose} aria-label="Close" className="inline-flex h-9 w-9 items-center justify-center rounded-full border-[1.5px] border-[#8c8c8c] text-white hover:bg-white/10"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg></button>}
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="inline-flex h-9 items-center rounded-full border-[1.5px] border-[#8c8c8c] px-4 text-[13.5px] font-bold text-white hover:bg-white/10">{l.label}</Link>
          ))}
        </div>
      </div>
      {steps.length > 0 && (
        <ol className={`m-0 mt-7 grid list-none gap-2.5 p-0 ${steps.length > 4 ? "grid-cols-2 md:grid-cols-3 lg:grid-cols-6" : "grid-cols-2 md:grid-cols-4"}`}>
          {steps.map((s, i) => (
            <li key={s}>
              <button type="button" aria-current={i === step ? "step" : undefined} disabled={!onStep || i > step}
                onClick={() => { if (onStep && i <= step) onStep(i); }}
                className={`h-[67px] w-full rounded-[14px] px-[15px] text-left ${i === step ? "bg-[#cd0c4d]" : "bg-[#555555]"} ${onStep && i <= step ? "cursor-pointer" : "cursor-default"}`}>
                <span className="block text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#f7f0f3]">Step {i + 1}</span>
                <span className="mt-0.5 block truncate font-[family-name:var(--font-display)] text-[19px] font-bold text-white">{s}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
      <p className="m-0 mt-4 text-[12.1px] text-[#e4e4e4]">{note}</p>
    </header>
  );
}

const footLink = "text-[13.5px] font-semibold text-[#e4e4e4] hover:text-white";
const crimson = "inline-flex h-[42px] items-center rounded-full bg-[#cd0c4d] px-[22px] text-sm font-bold text-white hover:bg-[#b00a42] disabled:opacity-50";

export function WizardFooter({ steps, step, busy, cancelHref, onCancel, onBack, onSaveDraft, onNext, onPublish, publishLabel, publishingLabel, extra }: {
  steps: string[]; step: number; busy: boolean; cancelHref: string; onCancel?: () => void;
  onBack: () => void; onSaveDraft: () => void; onNext: () => void; onPublish: () => void;
  publishLabel: string; publishingLabel: string; extra?: ReactNode;
}) {
  const last = step === steps.length - 1;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[28px] bg-[#373737] py-[15px] pl-[35px] pr-[18px]">
      <div className="flex flex-wrap items-center gap-7">
        {step === 0 ? (onCancel ? <button type="button" onClick={onCancel} className={footLink}>Cancel</button> : <Link href={cancelHref} className={footLink}>Cancel</Link>) : <button type="button" onClick={onBack} className={footLink}>Back</button>}
        {extra}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-xs font-semibold text-[#e4e4e4]">Step {step + 1} of {steps.length}</span>
        <button type="button" onClick={onSaveDraft} disabled={busy} className="inline-flex h-[42px] items-center rounded-full border-2 border-[#6f6f6f] px-[21px] text-[13.5px] font-bold text-white hover:bg-white/10 disabled:opacity-50">Save draft</button>
        {last
          ? <button type="button" onClick={onPublish} disabled={busy} className={crimson}>{busy ? publishingLabel : publishLabel}</button>
          : <button type="button" onClick={onNext} className={crimson}>Continue to {steps[step + 1]} →</button>}
      </div>
    </div>
  );
}

export function WizardSection({ n, title, caption, children }: { n: string; title: string; caption?: string; children: ReactNode }) {
  return (
    <section className={wizardCardCls}>
      <div className="mb-5 flex items-start gap-3.5">
        <span className="grid h-[33px] w-[33px] shrink-0 place-items-center rounded-xl bg-[#cd0c4d] font-[family-name:var(--font-display)] text-sm font-bold text-white">{n}</span>
        <div>
          <h3 className="m-0 font-[family-name:var(--font-display)] text-[18px] font-semibold leading-[1.3] tracking-[-0.01em] text-[#363636]">{title}</h3>
          {caption && <p className="m-0 mt-1 w-fit rounded-full bg-[#fbeff3] px-[9px] py-0.5 text-[11.9px] font-semibold text-[#d10a4d]">{caption}</p>}
        </div>
      </div>
      <div className="space-y-5">{children}</div>
    </section>
  );
}

/** Footer bar for the staffing / legacy wizards, which drive their own labels (Continue, Post request, …). */
export function WizardBar({ step, total, backLabel, backDisabled, onBack, onNext, nextLabel, nextDisabled, saving, onSaveDraft }: {
  step: number; total: number; backLabel: string; backDisabled?: boolean; onBack: () => void;
  onNext: () => void; nextLabel: string; nextDisabled?: boolean; saving?: boolean; onSaveDraft?: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[28px] bg-[#373737] py-[15px] pl-[35px] pr-[18px]">
      <button type="button" onClick={onBack} disabled={backDisabled} className={`${footLink} disabled:opacity-40`}>{backLabel}</button>
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-xs font-semibold text-[#e4e4e4]">Step {step + 1} of {total}</span>
        {onSaveDraft && <button type="button" onClick={onSaveDraft} disabled={saving} className="inline-flex h-[42px] items-center rounded-full border-2 border-[#6f6f6f] px-[21px] text-[13.5px] font-bold text-white hover:bg-white/10 disabled:opacity-50">Save draft</button>}
        <button type="button" onClick={onNext} disabled={nextDisabled || saving} className={crimson}>{saving ? "Saving…" : nextLabel}</button>
      </div>
    </div>
  );
}
