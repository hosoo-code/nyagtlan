/** Excel-friendly CSV: UTF-8 BOM (so Cyrillic opens correctly), CRLF, quoted cells, formula-injection guard on text. */
export type Cell = string | number | null | undefined;

function cell(v: Cell): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") return String(v);
  const s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v; // text only: never let user text act as a formula
  return /[",\r\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: Cell[][]): string {
  return "﻿" + rows.map(r => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

export function csvResponse(rows: Cell[][], filename: string) {
  return new Response(toCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store"
    }
  });
}

/** Numeric DB strings -> numbers so Excel treats them as numbers. */
export const n = (v: string | number | null | undefined) => Number(v ?? 0);
