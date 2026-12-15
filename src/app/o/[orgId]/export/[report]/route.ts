import { requireOrg } from "@/lib/auth/org";
import { csvResponse, n, type Cell } from "@/lib/csv";
import { today, yearStart, isDate } from "@/lib/dates";

type Ctx = { params: Promise<{ orgId: string; report: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const { orgId, report } = await params;
  const { supabase, org } = await requireOrg(orgId);
  const q = new URL(req.url).searchParams;
  const from = isDate(q.get("from") ?? undefined) ? q.get("from")! : yearStart();
  const to = isDate(q.get("to") ?? undefined) ? q.get("to")! : today();
  const head: Cell[][] = [[org.display_name], []];
  const file = (name: string) => `${name}-${to}.csv`;
  const fail = (e: { message: string }) => new Response(e.message, { status: 500 });

  if (report === "trial-balance") {
    const { data, error } = await supabase.rpc("trial_balance", { p_org: orgId, p_from: from, p_to: to });
    if (error) return fail(error);
    return csvResponse([...head, ["Гүйлгээ баланс", `${from} — ${to}`, org.base_currency], [],
      ["Код", "Данс", "Эхний Дт", "Эхний Кт", "Гүйлгээ Дт", "Гүйлгээ Кт", "Эцсийн Дт", "Эцсийн Кт"],
      ...(data ?? []).map((r: Record<string, string>) => [r.account_code, r.account_name, n(r.opening_debit), n(r.opening_credit), n(r.period_debit), n(r.period_credit), n(r.closing_debit), n(r.closing_credit)])], file("trial-balance"));
  }
  if (report === "income-statement") {
    const { data, error } = await supabase.rpc("income_statement", { p_org: orgId, p_from: from, p_to: to });
    if (error) return fail(error);
    const rows = (data ?? []) as { account_code: string; account_name: string; account_type: string; amount: string }[];
    const sum = (t: string) => rows.filter(r => r.account_type === t).reduce((s, r) => s + Math.round(n(r.amount) * 100), 0) / 100;
    return csvResponse([...head, ["Орлого, зардлын тайлан", `${from} — ${to}`, org.base_currency], [], ["Төрөл", "Код", "Данс", "Дүн"],
      ...rows.map(r => [r.account_type === "revenue" ? "Орлого" : "Зардал", r.account_code, r.account_name, n(r.amount)] as Cell[]),
      [], ["", "", "Нийт орлого", sum("revenue")], ["", "", "Нийт зардал", sum("expense")], ["", "", "Цэвэр ашиг (алдагдал)", (Math.round(sum("revenue") * 100) - Math.round(sum("expense") * 100)) / 100]], file("income-statement"));
  }
  if (report === "balance-sheet") {
    const { data, error } = await supabase.rpc("balance_sheet", { p_org: orgId, p_as_of: to });
    if (error) return fail(error);
    const T: Record<string, string> = { asset: "Хөрөнгө", liability: "Өр төлбөр", equity: "Эздийн өмч" };
    return csvResponse([...head, ["Санхүүгийн байдлын тайлан", to, org.base_currency], [], ["Төрөл", "Код", "Данс", "Дүн"],
      ...(data ?? []).map((r: Record<string, string>) => [T[r.account_type] ?? r.account_type, r.account_code, r.account_name, n(r.amount)] as Cell[])], file("balance-sheet"));
  }
  if (report === "cash-flow") {
    const [{ data, error }, open, close] = await Promise.all([
      supabase.rpc("cash_flow", { p_org: orgId, p_from: from, p_to: to }),
      supabase.rpc("cash_balance", { p_org: orgId, p_as_of: new Date(new Date(from).getTime() - 86400000).toISOString().slice(0, 10) }),
      supabase.rpc("cash_balance", { p_org: orgId, p_as_of: to })
    ]);
    if (error) return fail(error);
    const S: Record<string, string> = { operating: "Үндсэн үйл ажиллагаа", investing: "Хөрөнгө оруулалт", financing: "Санхүүгийн үйл ажиллагаа" };
    return csvResponse([...head, ["Мөнгөн гүйлгээний тайлан (шууд арга)", `${from} — ${to}`, org.base_currency], [], ["Хэсэг", "Код", "Данс", "Дүн"],
      ["", "", "Эхний үлдэгдэл", n(open.data)],
      ...(data ?? []).map((r: Record<string, string>) => [S[r.section] ?? r.section, r.account_code, r.account_name, n(r.amount)] as Cell[]),
      ["", "", "Эцсийн үлдэгдэл", n(close.data)]], file("cash-flow"));
  }
  if (report === "journal") {
    const { data, error } = await supabase.from("journal_lines")
      .select("line_number,description,debit,credit,base_debit,base_credit,chart_of_accounts(code,name),parties(name),journal_entries!inner(journal_number,entry_date,description,status,currency)")
      .eq("organization_id", orgId).gte("journal_entries.entry_date", from).lte("journal_entries.entry_date", to).limit(20000);
    if (error) return fail(error);
    type L = { line_number: number; description: string | null; debit: string; credit: string; chart_of_accounts: { code: string; name: string } | null; parties: { name: string } | null; journal_entries: { journal_number: string; entry_date: string; description: string; status: string; currency: string } };
    const rows = ((data ?? []) as unknown as L[]).sort((a, b) => a.journal_entries.entry_date.localeCompare(b.journal_entries.entry_date) || a.journal_entries.journal_number.localeCompare(b.journal_entries.journal_number) || a.line_number - b.line_number);
    return csvResponse([...head, ["Журналын бичилт", `${from} — ${to}`], [], ["Дугаар", "Огноо", "Төлөв", "Утга", "Данс", "Харилцагч", "Тайлбар", "Валют", "Дебет", "Кредит"],
      ...rows.map(r => [r.journal_entries.journal_number, r.journal_entries.entry_date, r.journal_entries.status, r.journal_entries.description, `${r.chart_of_accounts?.code ?? ""} ${r.chart_of_accounts?.name ?? ""}`, r.parties?.name, r.description, r.journal_entries.currency, n(r.debit), n(r.credit)] as Cell[])], file("journal"));
  }
  return new Response("Not found", { status: 404 });
}
