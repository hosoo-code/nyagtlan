import { requireOrg, CAN_DRAFT } from "@/lib/auth/org";
import { Card, PageTitle, ErrorBanner, Table, btnCls, inputCls } from "@/components/ui";
import { createPartyAction } from "@/modules/accounting/actions";

const KIND: Record<string, string> = { customer: "Худалдан авагч", supplier: "Нийлүүлэгч", both: "Хоёулаа" };

export default async function PartiesPage({ params, searchParams }: { params: Promise<{ orgId: string }>; searchParams: Promise<{ error?: string }> }) {
  const { orgId } = await params; const { error } = await searchParams;
  const { supabase, role } = await requireOrg(orgId);
  const { data: parties } = await supabase.from("parties").select("*").eq("organization_id", orgId).order("party_code");
  return (
    <>
      <PageTitle title="Харилцагчид" sub="Худалдан авагч, нийлүүлэгч" />
      <ErrorBanner message={error} />
      {CAN_DRAFT.includes(role) && (
        <Card title="Харилцагч нэмэх">
          <form action={createPartyAction.bind(null, orgId)} className="grid gap-3 md:grid-cols-4">
            <label className="text-xs font-medium">Код<input required name="partyCode" className={inputCls} /></label>
            <label className="text-xs font-medium md:col-span-2">Нэр<input required name="name" className={inputCls} /></label>
            <label className="text-xs font-medium">Төрөл<select name="partyType" className={inputCls}>{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label className="text-xs font-medium">Регистр<input name="registrationNumber" className={inputCls} /></label>
            <label className="text-xs font-medium">ТТД<input name="taxNumber" className={inputCls} /></label>
            <label className="text-xs font-medium">Утас<input name="phone" className={inputCls} /></label>
            <label className="text-xs font-medium">Имэйл<input name="email" type="email" className={inputCls} /></label>
            <div className="md:col-span-4 text-right"><button className={btnCls}>Нэмэх</button></div>
          </form>
        </Card>)}
      <Card><Table head={["Код", "Нэр", "Төрөл", "Регистр", "Утас"]}>
        {(parties ?? []).map(p => (<tr key={p.id}><td className="px-3 py-2 font-mono">{p.party_code}</td><td className="px-3 py-2">{p.name}</td>
          <td className="px-3 py-2">{KIND[p.party_type]}</td><td className="px-3 py-2">{p.registration_number}</td><td className="px-3 py-2">{p.phone}</td></tr>))}
      </Table></Card>
    </>
  );
}
