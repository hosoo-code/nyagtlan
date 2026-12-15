import type { ReactNode } from "react";

export const inputCls = "mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500";
export const btnCls = "rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60";
export const btnGhost = "rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold hover:bg-slate-50";
export const btnDanger = "rounded-xl border border-red-200 bg-white px-4 py-2 text-sm font-semibold text-red-600 hover:bg-red-50";

export function Card({ title, children, right }: { title?: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="mt-6 rounded-2xl border border-slate-100 bg-white p-5 shadow-panel">
      {(title || right) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h2 className="text-lg font-bold">{title}</h2>}{right}
        </div>
      )}
      {children}
    </section>
  );
}

export function PageTitle({ title, sub }: { title: string; sub?: string }) {
  return (<div><h1 className="text-2xl font-bold">{title}</h1>{sub && <p className="mt-1 text-sm text-slate-500">{sub}</p>}</div>);
}

export function ErrorBanner({ message }: { message?: string }) {
  if (!message) return null;
  return <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{message}</div>;
}

export function Table({ head, children, right = [] }: { head: string[]; children: ReactNode; right?: number[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead><tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-500">
          {head.map((h, i) => <th key={h} className={`px-3 py-2 font-semibold ${right.includes(i) ? "text-right" : ""}`}>{h}</th>)}
        </tr></thead>
        <tbody className="divide-y divide-slate-100">{children}</tbody>
      </table>
    </div>
  );
}

const STATUS: Record<string, [string, string]> = {
  draft: ["Ноорог", "bg-amber-50 text-amber-700"], posted: ["Батлагдсан", "bg-emerald-50 text-emerald-700"],
  reversed: ["Буцаагдсан", "bg-slate-100 text-slate-600"], open: ["Нээлттэй", "bg-emerald-50 text-emerald-700"],
  closed: ["Хаагдсан", "bg-slate-100 text-slate-600"]
};
export function Badge({ status }: { status: string }) {
  const [label, cls] = STATUS[status] ?? [status, "bg-slate-100"];
  return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${cls}`}>{label}</span>;
}

export function DateRange({ from, to, extra }: { from: string; to: string; extra?: ReactNode }) {
  return (
    <form className="flex flex-wrap items-end gap-3">
      <label className="text-xs font-medium">Эхлэх<input name="from" type="date" defaultValue={from} className={inputCls} /></label>
      <label className="text-xs font-medium">Дуусах<input name="to" type="date" defaultValue={to} className={inputCls} /></label>
      {extra}
      <button className={btnGhost}>Шүүх</button>
    </form>
  );
}
