import { requireOrg, CAN_DRAFT } from "@/lib/auth/org";
import { Card, PageTitle, ErrorBanner, Table, btnCls, inputCls, btnGhost } from "@/components/ui";
import { createAccountAction, toggleAccountAction } from "@/modules/accounting/actions";

const TYPE: Record<string, string> = { asset: "Хөрөнгө", liability: "Өр төлбөр", equity: "Эздийн өмч", revenue: "Орлого", expense: "Зардал" };

export default async function AccountsPage({ params, searchParams }: { params: Promise<{ orgId: string }>; searchParams: Promise<{ error?: string }> }) {
  const { orgId } = await params; const { error } = await searchParams;
  const { supabase, role } = await requireOrg(orgId);
  const { data: accounts } = await supabase.from("chart_of_accounts").select("*").eq("organization_id", orgId).order("code");
  const headers = (accounts ?? []).filter(a => a.is_header);
  const canEdit = ["owner", "admin", "accountant"].includes(role);
  return (
    <>
      <PageTitle title="Дансны төлөвлөгөө" sub="Эхлэлийн загвар — албан ёсны жагсаалт биш. Нягтлан бодогчоор шалгуулж баталгаажуулна." />
      <ErrorBanner message={error} />
      {canEdit && (
        <Card title="Данс нэмэх">
          <form action={createAccountAction.bind(null, orgId)} className="grid gap-3 md:grid-cols-6">
            <label className="text-xs font-medium">Код<input required name="code" className={inputCls} /></label>
            <label className="text-xs font-medium md:col-span-2">Нэр<input required name="name" className={inputCls} /></label>
            <label className="text-xs font-medium">Төрөл
              <select name="accountType" className={inputCls}>{Object.entries(TYPE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label className="text-xs font-medium">Үлдэгдлийн тал
              <select name="normalBalance" className={inputCls}><option value="debit">Дебет</option><option value="credit">Кредит</option></select></label>
            <label className="text-xs font-medium">Эх данс
              <select name="parentId" className={inputCls}><option value="">—</option>{headers.map(h => <option key={h.id} value={h.id}>{h.code} {h.name}</option>)}</select></label>
            <label className="flex items-center gap-2 text-xs font-medium"><input type="checkbox" name="isHeader" /> Бүлгийн данс</label>
            <label className="flex items-center gap-2 text-xs font-medium"><input type="checkbox" name="requiresParty" /> Харилцагч шаардах</label>
            <label className="flex items-center gap-2 text-xs font-medium"><input type="checkbox" name="isCash" /> Мөнгөн хөрөнгө (касс, банк)</label>
            <div className="md:col-span-3 flex items-end justify-end"><button className={btnCls}>Нэмэх</button></div>
          </form>
        </Card>
      )}
      <Card>
        <Table head={["Код", "Нэр", "Төрөл", "Тал", "Бичилт", "Төлөв", ""]}>
          {(accounts ?? []).map(a => (
            <tr key={a.id} className={a.is_header ? "bg-slate-50 font-semibold" : ""}>
              <td className="px-3 py-2 font-mono">{a.code}</td><td className="px-3 py-2">{a.name}</td>
              <td className="px-3 py-2">{TYPE[a.account_type]}</td><td className="px-3 py-2">{a.normal_balance === "debit" ? "Дт" : "Кт"}</td>
              <td className="px-3 py-2">{a.allow_posting ? "Тийм" : "Үгүй"}{a.requires_party ? " · харилцагч" : ""}{a.is_cash ? " · мөнгө" : ""}</td>
              <td className="px-3 py-2">{a.is_active ? "Идэвхтэй" : "Идэвхгүй"}</td>
              <td className="px-3 py-2 text-right">{canEdit && (
                <form action={toggleAccountAction.bind(null, orgId, a.id, !a.is_active)}><button className={btnGhost}>{a.is_active ? "Идэвхгүй болгох" : "Идэвхжүүлэх"}</button></form>)}</td>
            </tr>))}
        </Table>
      </Card>
    </>
  );
}
