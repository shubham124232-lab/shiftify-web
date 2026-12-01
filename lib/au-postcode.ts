// State for an Australian postcode, for forms that ask only for the suburb and postcode.
export function stateFromPostcode(pc: string, fallback: string): string {
  if (!/^\d{4}$/.test(pc)) return fallback;
  const n = Number(pc);
  if ((n >= 2600 && n <= 2618) || (n >= 2900 && n <= 2920)) return "ACT";
  const d = pc[0];
  return d === "2" ? "NSW" : d === "3" || d === "8" ? "VIC" : d === "4" || d === "9" ? "QLD" : d === "5" ? "SA" : d === "6" ? "WA" : d === "7" ? "TAS" : d === "0" ? "NT" : fallback;
}
