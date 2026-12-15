import Link from "next/link";
import { requireOrg } from "@/lib/auth/org";
import { Card, PageTitle, Table, inputCls, btnGhost } from "@/components/ui";
import { formatNumber } from "@/lib/money";
import { today, yearStart, isDate } from "@/lib/dates";

export default async function LedgerPage({ params, searchParams }: { params: Promise<{ orgId: string }>; searchParams: Promise<{ account?: string; from?: string; to?: string }> }) {
  const { orgId } = await params; const sp = await searchParams;
  const { supabase } = await requireOrg(orgId);
  const from = isDate(sp.from) ? sp.from : yearStart(); const to = isDate(sp.to) ? sp.to : today();
  const { data: accounts } = await supabase.from("chart_of_accounts").select("id,code,name,account_type,normal_balance").eq("organization_id", orgId).eq("allow_posting", true).order("code");
  const acc = accounts?.find(a => a.id === sp.account);

  let rows: { journal_entry_id: string; journal_number: string; entry_date: string; journal_description: string; party_name: string | null; base_debit: string; base_credit: string }[] = [];
  let opening = 0;
  if (acc) {
    // opening balance: all posted lines before `from` (revenue/expense reset each fiscal year)
    const isPL = acc.account_type === "revenue" || acc.account_type === "expense";
    let fyStart = "0001-01-01";
    if (isPL) {
      const { data: fy } = await supabase.from("fiscal_years").select("starts_on").eq("organization_id", orgId).lte("starts_on", from).gte("ends_on", from).maybeSingle();
      fyStart = fy?.starts_on ?? from;
    }
    const { data: prev } = await supabase.from("v_general_ledger").select("base_debit,base_credit").eq("organization_id", orgId).eq("account_id", acc.id).lt("entry_date", from).gte("entry_date", fyStart);
    opening = (prev ?? []).reduce((s, r) => s + Math.round(Number(r.base_debit) * 100) - Math.round(Number(r.base_credit) * 100), 0);
    const { data } = await supabase.from("v_general_ledger").select("journal_entry_id,journal_number,entry_date,journal_description,party_name,base_debit,base_credit")
      .eq("organization_id", orgId).eq("account_id", acc.id).gte("entry_date", from).lte("entry_date", to).order("entry_date").order("journal_number").order("line_number");
    rows = (data ?? []) as typeof rows;
  }
  let run = opening;
  const sign = acc?.normal_balance === "credit" ? -1 : 1; // display running balance on the account's normal side
  return (
    <>
      <PageTitle title="Ерөнхий дэвтэр" sub="Батлагдсан журналын мөрүүдээс (суурь валютаар)" />
      <Card>
        <form className="flex flex-wrap items-end gap-3">
          <label className="text-xs font-medium">Данс<select name="account" defaultValue={sp.account ?? ""} className={inputCls}>
            <option value="">— сонгох —</option>{accounts?.map(a => <option key={a.id} value={a.id}>{a.code} {a.name}</option>)}</select></label>
          <label className="text-xs font-medium">Эхлэх<input type="date" name="from" defaultValue={from} className={inputCls} /></label>
          <label className="text-xs font-medium">Дуусах<input type="date" name="to" defaultValue={to} className={inputCls} /></label>
          <button className={btnGhost}>Харах</button>
        </form>
      </Card>
      {acc && (
        <Card title={`${acc.code} ${acc.name}`}>
          <Table head={["Огноо", "Журнал", "Утга", "Харилцагч", "Дебет", "Кредит", "Үлдэгдэл"]} right={[4, 5, 6]}>
            <tr className="bg-slate-50"><td className="px-3 py-2" colSpan={6}>Эхний үлдэгдэл</td><td className="px-3 py-2 text-right font-semibold">{formatNumber(sign * opening / 100)}</td></tr>
            {rows.map((r, i) => {
              const d = Math.round(Number(r.base_debit) * 100), c = Math.round(Number(r.base_credit) * 100); run += d - c;
              return (<tr key={i}><td className="px-3 py-2">{r.entry_date}</td>
                <td className="px-3 py-2 font-mono"><Link className="text-blue-600 underline" href={`/o/${orgId}/journal/${r.journal_entry_id}`}>{r.journal_number}</Link></td>
                <td className="px-3 py-2">{r.journal_description}</td><td className="px-3 py-2">{r.party_name}</td>
                <td className="px-3 py-2 text-right">{d ? formatNumber(d / 100) : ""}</td><td className="px-3 py-2 text-right">{c ? formatNumber(c / 100) : ""}</td>
                <td className="px-3 py-2 text-right">{formatNumber(sign * run / 100)}</td></tr>);
            })}
            <tr className="font-semibold"><td className="px-3 py-2" colSpan={6}>Эцсийн үлдэгдэл</td><td className="px-3 py-2 text-right">{formatNumber(sign * run / 100)}</td></tr>
          </Table>
        </Card>)}
    </>
  );
}
