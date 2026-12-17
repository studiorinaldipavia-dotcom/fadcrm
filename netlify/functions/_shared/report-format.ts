// Formattazione italiana per schermata e PDF: migliaia con il punto, decimali con la virgola.
// (Stesso codice in src/lib/reportFormat.ts: tenerli identici.)
export type FmtUnit = "count" | "percent" | "seconds" | "ratio";

const group = (intPart: string) => intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ".");

export function fmtNumber(n: number, decimals = 0): string {
  const [i, d] = Math.abs(n).toFixed(decimals).split(".");
  return `${n < 0 ? "-" : ""}${group(i)}${d ? `,${d}` : ""}`;
}

/** sotto 60 s "45s", sotto un'ora "2m 05s", altrimenti "4h 43m" */
export function fmtDuration(totalSeconds: number): string {
  const s = Math.round(totalSeconds);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`;
  return `${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}m`;
}

export function fmtValue(value: number | null | undefined, unit: FmtUnit): string {
  if (value === null || value === undefined) return "-";
  if (unit === "percent") return `${fmtNumber(value, 1)}%`;
  if (unit === "ratio") return fmtNumber(value, 2);
  if (unit === "seconds") return fmtDuration(value);
  return fmtNumber(value, 0);
}

/** "2026-11-01" -> "01/11/2026" */
export const fmtDate = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
