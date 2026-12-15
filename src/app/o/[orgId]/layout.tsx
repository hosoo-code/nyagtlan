import Link from "next/link";
import { requireOrg } from "@/lib/auth/org";

const NAV = [
  ["", "Нүүр"], ["/journal", "Журнал"], ["/ledger", "Дэвтэр"], ["/accounts", "Данс"], ["/parties", "Харилцагч"],
  ["/reports/trial-balance", "Тэнцэл"], ["/reports/income-statement", "Орлого, зардал"],
  ["/reports/balance-sheet", "Санхүүгийн байдал"], ["/periods", "Мөчлөг"], ["/members", "Гишүүд"]
];

export default async function OrgLayout({ children, params }: { children: React.ReactNode; params: Promise<{ orgId: string }> }) {
  const { orgId } = await params;
  const { org, role } = await requireOrg(orgId);
  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-3">
          <div className="flex items-center gap-3">
            <Link href="/dashboard" className="grid h-9 w-9 place-items-center rounded-xl bg-blue-600 font-black text-white">A</Link>
            <div><p className="text-sm font-bold leading-tight">{org.display_name}</p>
              <p className="text-xs text-slate-500">{role} · {org.base_currency}</p></div>
          </div>
          <form action="/auth/signout" method="post"><button className="text-sm font-semibold text-slate-600">Гарах</button></form>
        </div>
        <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 pb-2">
          {NAV.map(([href, label]) => (
            <Link key={href} href={`/o/${orgId}${href}`} className="whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100">{label}</Link>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-6xl p-6">{children}</main>
    </div>
  );
}
