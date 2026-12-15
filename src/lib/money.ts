/** Currency-safe helpers. All arithmetic is done on integer minor units (cents), never floats. */
export const AMOUNT_RE = /^(0|[1-9]\d*)(\.\d{1,2})?$/;

export function toCents(value: string | number | null | undefined): number {
  const s = String(value ?? "").trim().replace(/,/g, "");
  if (s === "") return 0;
  if (!AMOUNT_RE.test(s)) return NaN;
  const [int, frac = ""] = s.split(".");
  return Number(int) * 100 + Number((frac + "00").slice(0, 2));
}

export function fromCents(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

export function formatMnt(value: number | string | null | undefined) {
  const amount = typeof value === "string" ? Number(value) : (value ?? 0);
  return new Intl.NumberFormat("mn-MN", { style: "currency", currency: "MNT", maximumFractionDigits: 2 })
    .format(Number.isFinite(amount) ? amount : 0);
}

/** Plain grouped number for tables (no currency symbol). */
export function formatNumber(value: number | string | null | undefined) {
  const amount = typeof value === "string" ? Number(value) : (value ?? 0);
  return new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    .format(Number.isFinite(amount) ? amount : 0);
}
