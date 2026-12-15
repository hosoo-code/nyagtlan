"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createJournalDraftAction, updateJournalDraftAction } from "@/modules/accounting/actions";
import { toCents, fromCents, formatNumber } from "@/lib/money";
import { Plus, X } from "lucide-react";
import { btnCls, btnGhost, inputCls, ErrorBanner, CheckNote } from "@/components/ui";

type Opt = { id: string; code?: string; party_code?: string; name: string };
type Period = { id: string; name: string; starts_on: string; ends_on: string };
type Line = { accountId: string; partyId: string; description: string; debit: string; credit: string };
const blank = (): Line => ({ accountId: "", partyId: "", description: "", debit: "", credit: "" });

export type JournalInitial = { id: string; entryDate: string; description: string; currency: string; rate: string; lines: Line[] };

export function JournalForm({ orgId, baseCurrency, accounts, parties, periods, initial }:
  { orgId: string; baseCurrency: string; accounts: Opt[]; parties: Opt[]; periods: Period[]; initial?: JournalInitial }) {
  const router = useRouter();
  const [entryDate, setEntryDate] = useState(initial?.entryDate ?? new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState(initial?.description ?? "");
  const [currency, setCurrency] = useState(initial?.currency ?? baseCurrency);
  const [rate, setRate] = useState(initial?.rate ?? "1");
  const [lines, setLines] = useState<Line[]>(initial?.lines ?? [blank(), blank()]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const period = useMemo(() => periods.find(p => entryDate >= p.starts_on && entryDate <= p.ends_on), [periods, entryDate]);
  const debit = lines.reduce((s, l) => s + (toCents(l.debit) || 0), 0);
  const credit = lines.reduce((s, l) => s + (toCents(l.credit) || 0), 0);
  const diff = debit - credit;
  const set = (i: number, patch: Partial<Line>) => setLines(ls => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  async function submit() {
    setError("");
    if (!period) return setError("Огноонд тохирох нээлттэй мөчлөг олдсонгүй.");
    setBusy(true);
    const payload = {
      organizationId: orgId, periodId: period.id, entryDate, description, currency,
      exchangeRate: currency === baseCurrency ? "1" : rate,
      lines: lines.map(l => ({ ...l, debit: l.debit || "0", credit: l.credit || "0" }))
    };
    const res = initial ? await updateJournalDraftAction(initial.id, payload) : await createJournalDraftAction(payload);
    setBusy(false);
    if (!res.ok) return setError(res.error);
    router.push(`/o/${orgId}/journal/${res.id}`);
  }

  return (
    <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-panel">
      <div className="grid gap-3 md:grid-cols-4">
        <label className="text-xs font-medium">Огноо<input type="date" value={entryDate} onChange={e => setEntryDate(e.target.value)} className={inputCls} /></label>
        <label className="text-xs font-medium md:col-span-2">Утга<input value={description} onChange={e => setDescription(e.target.value)} className={inputCls} /></label>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs font-medium">Валют<input maxLength={3} value={currency} onChange={e => setCurrency(e.target.value.toUpperCase())} className={inputCls} /></label>
          <label className="text-xs font-medium">Ханш<input disabled={currency === baseCurrency} value={currency === baseCurrency ? "1" : rate} onChange={e => setRate(e.target.value)} className={inputCls} /></label>
        </div>
      </div>
      <p className="mt-2 text-xs text-slate-500">Мөчлөг: {period ? period.name : "олдсонгүй"}</p>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead><tr className="text-left text-xs font-semibold text-slate-500"><th className="px-1 py-2">Данс</th><th className="px-1">Харилцагч</th><th className="px-1">Тайлбар</th><th className="px-1 text-right">Дебет</th><th className="px-1 text-right">Кредит</th><th /></tr></thead>
          <tbody>{lines.map((l, i) => (
            <tr key={i}>
              <td className="px-1 py-1"><select value={l.accountId} onChange={e => set(i, { accountId: e.target.value })} className={inputCls}>
                <option value="">— сонгох —</option>{accounts.map(a => <option key={a.id} value={a.id}>{a.code} {a.name}</option>)}</select></td>
              <td className="px-1"><select value={l.partyId} onChange={e => set(i, { partyId: e.target.value })} className={inputCls}>
                <option value="">—</option>{parties.map(p => <option key={p.id} value={p.id}>{p.party_code} {p.name}</option>)}</select></td>
              <td className="px-1"><input value={l.description} onChange={e => set(i, { description: e.target.value })} className={inputCls} /></td>
              <td className="px-1"><input inputMode="decimal" value={l.debit} onChange={e => set(i, { debit: e.target.value, credit: e.target.value ? "" : l.credit })} className={`${inputCls} tnum text-right`} /></td>
              <td className="px-1"><input inputMode="decimal" value={l.credit} onChange={e => set(i, { credit: e.target.value, debit: e.target.value ? "" : l.debit })} className={`${inputCls} tnum text-right`} /></td>
              <td className="px-1"><button type="button" disabled={lines.length <= 2} onClick={() => setLines(ls => ls.filter((_, j) => j !== i))} className="text-slate-400 hover:text-red-600" aria-label="Мөр устгах"><X size={16} aria-hidden /></button></td>
            </tr>))}</tbody>
          <tfoot><tr className="border-t border-slate-200 font-semibold">
            <td colSpan={3} className="px-1 py-2"><button type="button" className={btnGhost} onClick={() => setLines(ls => [...ls, blank()])}><span className="inline-flex items-center gap-1.5"><Plus size={14} aria-hidden />Мөр нэмэх</span></button></td>
            <td className="px-1 text-right">{formatNumber(debit / 100)}</td><td className="px-1 text-right">{formatNumber(credit / 100)}</td><td /></tr></tfoot>
        </table>
      </div>
      <CheckNote ok={diff === 0 && debit > 0} warn="amber">
        {diff === 0 && debit > 0 ? "Тэнцсэн" : `Зөрүү: ${fromCents(Math.abs(diff))}`}
      </CheckNote>
      <ErrorBanner message={error} />
      <div className="mt-4 flex justify-end"><button disabled={busy} onClick={submit} className={btnCls}>{busy ? "Хадгалж байна..." : initial ? "Өөрчлөлт хадгалах" : "Ноорог хадгалах"}</button></div>
    </div>
  );
}
