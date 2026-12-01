// A referral with an undecided schedule is stored with a fixed far-future start (see Backend/src/lib/schedule.ts).
// Every place that prints a shift time goes through these so the placeholder date is never shown.
export const SCHEDULE_TBC_LABEL = "Schedule to be agreed";

export function isScheduleTbc(value: string | Date | null | undefined): boolean {
  return !!value && new Date(value).getUTCFullYear() >= 2099;
}

export function shiftText(value: string | Date | null | undefined, text: string): string {
  return isScheduleTbc(value) ? SCHEDULE_TBC_LABEL : text;
}
