import type { ReactNode } from "react";
import { CheckCircle2, AlertTriangle, Download } from "lucide-react";
import { PrintButton } from "./print-button";

const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600";
export const inputCls = "mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-[inset_0_1px_0_rgba(20,32,58,0.03)] transition-colors hover:border-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20";
export const btnCls = `rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-[background-color,transform] duration-150 hover:bg-blue-700 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-60 ${focus}`;
export const btnGhost = `rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition-[background-color,transform] duration-150 hover:bg-slate-50 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-60 ${focus}`;
export const btnDanger = `rounded-xl border border-red-200 bg-white px-4 py-2 text-sm font-semibold text-red-700 transition-colors hover:bg-red-50 ${focus}`;
export const linkCls = "font-medium text-blue-700 underline decoration-blue-300 hover:decoration-blue-700";

export function Card({ title, children, right }: { title?: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="rise mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-panel">
      {(title || right) && (
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          {title && <h2 className="text-base font-semibold text-slate-900">{title}</h2>}{right}
        </div>
      )}
      {children}
    </section>
  );
}

export function PageTitle({ title, sub }: { title: string; sub?: string }) {
  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
      {sub && <p className="mt-1 max-w-prose text-sm text-slate-500">{sub}</p>}
    </div>
  );
}

export function ErrorBanner({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <div role="alert" className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
      <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden />{message}
    </div>
  );
}

/** Reconciliation / balance check line: icon + text, never colour alone. */
export function CheckNote({ ok, children, warn = "red" }: { ok: boolean; children: ReactNode; warn?: "red" | "amber" }) {
  const bad = warn === "amber" ? "text-amber-800" : "text-red-700";
  return (
    <p className={`mt-4 inline-flex items-center gap-1.5 text-sm font-medium ${ok ? "text-emerald-700" : bad}`}>
      {ok ? <CheckCircle2 size={16} aria-hidden /> : <AlertTriangle size={16} aria-hidden />}{children}
    </p>
  );
}

export function Stat({ label, value, tone }: { label: string; value: string; tone?: "neg" | "pos" }) {
  return (
    <div className="rise rounded-2xl border border-slate-200 bg-white p-4 shadow-panel">
      <p className="text-sm text-slate-500">{label}</p>
      <p className={`tnum mt-1 text-2xl font-semibold tracking-tight ${tone === "neg" ? "text-red-700" : "text-slate-900"}`}>{value}</p>
    </div>
  );
}

export function Table({ head, children, right = [] }: { head: string[]; children: ReactNode; right?: number[] }) {
  return (
    <div className="-mx-1 overflow-x-auto">
      <table className="w-full text-sm [&_tbody_tr:hover]:bg-slate-50 [&_tbody_td]:align-top">
        <thead><tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold text-slate-500">
          {head.map((h, i) => <th key={h} scope="col" className={`whitespace-nowrap px-3 py-2.5 ${right.includes(i) ? "text-right" : ""}`}>{h}</th>)}
        </tr></thead>
        <tbody className="divide-y divide-slate-100">{children}</tbody>
      </table>
    </div>
  );
}

const STATUS: Record<string, [string, string, string]> = {
  draft: ["Ноорог", "bg-amber-50 text-amber-800 ring-amber-200", "bg-amber-500"],
  posted: ["Батлагдсан", "bg-emerald-50 text-emerald-800 ring-emerald-200", "bg-emerald-500"],
  reversed: ["Буцаагдсан", "bg-slate-100 text-slate-700 ring-slate-200", "bg-slate-400"],
  open: ["Нээлттэй", "bg-emerald-50 text-emerald-800 ring-emerald-200", "bg-emerald-500"],
  closed: ["Хаагдсан", "bg-slate-100 text-slate-700 ring-slate-200", "bg-slate-400"]
};
export function Badge({ status }: { status: string }) {
  const [label, cls, dot] = STATUS[status] ?? [status, "bg-slate-100 text-slate-700 ring-slate-200", "bg-slate-400"];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${cls}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} aria-hidden />{label}
    </span>
  );
}

export function DateRange({ from, to, extra }: { from: string; to: string; extra?: ReactNode }) {
  return (
    <form className="flex flex-wrap items-end gap-3">
      <label className="text-xs font-medium text-slate-600">Эхлэх<input name="from" type="date" defaultValue={from} className={inputCls} /></label>
      <label className="text-xs font-medium text-slate-600">Дуусах<input name="to" type="date" defaultValue={to} className={inputCls} /></label>
      {extra}
      <button className={btnGhost}>Шүүх</button>
    </form>
  );
}

/** CSV download (opens in Excel) + browser print (choose "Save as PDF"). Hidden when printing. */
export function ExportActions({ orgId, report, from, to }: { orgId: string; report: string; from?: string; to: string }) {
  const qs = new URLSearchParams({ ...(from ? { from } : {}), to }).toString();
  return (
    <div className="no-print flex gap-2">
      <a href={`/o/${orgId}/export/${report}?${qs}`} className={btnGhost + " inline-flex items-center gap-1.5"}><Download size={14} aria-hidden />Excel (CSV)</a>
      <PrintButton />
    </div>
  );
}
