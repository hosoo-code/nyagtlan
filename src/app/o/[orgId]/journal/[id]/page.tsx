import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOrg, CAN_POST, CAN_DRAFT } from "@/lib/auth/org";
import { Card, PageTitle, ErrorBanner, Table, Badge, btnCls, btnGhost, btnDanger, inputCls } from "@/components/ui";
import { formatNumber } from "@/lib/money";
import { today } from "@/lib/dates";
import { postJournalAction, deleteDraftAction, reverseJournalAction } from "@/modules/accounting/actions";

export default async function JournalDetail({ params, searchParams }: { params: Promise<{ orgId: string; id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { orgId, id } = await params; const { error } = await searchParams;
  const { supabase, role } = await requireOrg(orgId);
  const { data: e } = await supabase.from("journal_entries").select("*").eq("id", id).eq("organization_id", orgId).maybeSingle();
  if (!e) notFound();
  const { data: lines } = await supabase.from("journal_lines")
    .select("line_number,description,debit,credit,base_debit,base_credit,chart_of_accounts(code,name),parties(name)")
    .eq("journal_entry_id", id).order("line_number");
  const td = (lines ?? []).reduce((s, l) => s + Number(l.debit), 0);
  const tc = (lines ?? []).reduce((s, l) => s + Number(l.credit), 0);
  return (
    <>
      <PageTitle title={`${e.journal_number} · ${e.description}`} sub={`${e.entry_date} · ${e.currency}${e.currency !== "MNT" ? ` @ ${e.exchange_rate}` : ""}`} />
      <div className="mt-2"><Badge status={e.status} /></div>
      <ErrorBanner message={error} />
      <Card>
        <Table head={["№", "Данс", "Харилцагч", "Тайлбар", "Дебет", "Кредит"]} right={[4, 5]}>
          {(lines ?? []).map(l => {
            const a = l.chart_of_accounts as unknown as { code: string; name: string } | null;
            const p = l.parties as unknown as { name: string } | null;
            return (<tr key={l.line_number}><td className="px-3 py-2">{l.line_number}</td><td className="px-3 py-2">{a?.code} {a?.name}</td>
              <td className="px-3 py-2">{p?.name}</td><td className="px-3 py-2">{l.description}</td>
              <td className="px-3 py-2 text-right">{Number(l.debit) ? formatNumber(l.debit) : ""}</td>
              <td className="px-3 py-2 text-right">{Number(l.credit) ? formatNumber(l.credit) : ""}</td></tr>);
          })}
          <tr className="font-semibold"><td colSpan={4} className="px-3 py-2">Дүн</td><td className="px-3 py-2 text-right">{formatNumber(td)}</td><td className="px-3 py-2 text-right">{formatNumber(tc)}</td></tr>
        </Table>
      </Card>
      {e.status === "draft" && (
        <div className="mt-4 flex flex-wrap gap-3">
          {CAN_DRAFT.includes(role) && <Link className={btnGhost} href={`/o/${orgId}/journal/${id}/edit`}>Засах</Link>}
          {CAN_POST.includes(role) && <form action={postJournalAction.bind(null, orgId, id)}><button className={btnCls}>Батлах</button></form>}
          {CAN_DRAFT.includes(role) && <form action={deleteDraftAction.bind(null, orgId, id)}><button className={btnDanger}>Ноорог устгах</button></form>}
        </div>)}
      {e.status === "posted" && CAN_POST.includes(role) && (
        <Card title="Буцаалт хийх">
          <form action={reverseJournalAction.bind(null, orgId, id)} className="flex flex-wrap items-end gap-3">
            <label className="text-xs font-medium">Буцаалтын огноо<input type="date" name="date" defaultValue={today()} required className={inputCls} /></label>
            <label className="text-xs font-medium">Шалтгаан<input name="reason" className={inputCls} /></label>
            <button className={btnDanger}>Буцаах</button>
          </form>
          <p className="mt-2 text-xs text-slate-500">Батлагдсан журналыг засахгүй. Эсрэг бичилт үүсгэж, шаардлагатай бол зөв журналыг шинээр бичнэ.</p>
        </Card>)}
    </>
  );
}
