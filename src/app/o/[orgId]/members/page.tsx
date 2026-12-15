import { requireOrg, CAN_ADMIN } from "@/lib/auth/org";
import { Card, PageTitle, ErrorBanner, Table, btnCls, btnGhost, inputCls } from "@/components/ui";
import { addMemberAction, setMemberAction } from "@/modules/identity/actions";

const ROLES = ["owner", "admin", "accountant", "operator", "viewer"];

export default async function MembersPage({ params, searchParams }: { params: Promise<{ orgId: string }>; searchParams: Promise<{ error?: string }> }) {
  const { orgId } = await params; const { error } = await searchParams;
  const { supabase, role, user } = await requireOrg(orgId);
  const { data: members } = await supabase.from("organization_members").select("user_id,role,is_active,profiles(full_name)").eq("organization_id", orgId);
  const admin = CAN_ADMIN.includes(role);
  const roleSelect = (def: string) => <select name="role" defaultValue={def} className={inputCls}>{ROLES.map(r => <option key={r}>{r}</option>)}</select>;
  return (
    <>
      <PageTitle title="Гишүүд, эрх" sub="Owner/admin: бүртгэлтэй хэрэглэгчийг имэйлээр нэмнэ" />
      <ErrorBanner message={error} />
      {admin && <Card title="Гишүүн нэмэх"><form action={addMemberAction.bind(null, orgId)} className="flex flex-wrap items-end gap-3">
        <label className="text-xs font-medium">Имэйл<input required type="email" name="email" className={inputCls} /></label>
        <label className="text-xs font-medium">Эрх{roleSelect("viewer")}</label><button className={btnCls}>Нэмэх</button></form></Card>}
      <Card><Table head={["Нэр", "Эрх", "Идэвхтэй", ""]}>
        {(members ?? []).map(m => {
          const p = m.profiles as unknown as { full_name: string } | null;
          return (<tr key={m.user_id}><td className="px-3 py-2">{p?.full_name}{m.user_id === user.id ? " (та)" : ""}</td>
            {admin ? (<td colSpan={3} className="px-3 py-2"><form action={setMemberAction.bind(null, orgId, m.user_id)} className="flex flex-wrap items-end gap-3">
              {roleSelect(m.role)}<label className="flex items-center gap-2 text-xs"><input type="checkbox" name="active" defaultChecked={m.is_active} /> Идэвхтэй</label><button className={btnGhost}>Хадгалах</button></form></td>)
              : (<><td className="px-3 py-2">{m.role}</td><td className="px-3 py-2">{m.is_active ? "Тийм" : "Үгүй"}</td><td /></>)}</tr>);
        })}
      </Table></Card>
    </>
  );
}
