import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Role = "owner" | "admin" | "accountant" | "operator" | "viewer";
export const CAN_POST: Role[] = ["owner", "admin", "accountant"];
export const CAN_DRAFT: Role[] = ["owner", "admin", "accountant", "operator"];
export const CAN_ADMIN: Role[] = ["owner", "admin"];

export async function requireOrg(orgId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: m } = await supabase
    .from("organization_members")
    .select("role, organizations(id, display_name, legal_name, base_currency)")
    .eq("organization_id", orgId).eq("user_id", user.id).eq("is_active", true).maybeSingle();
  if (!m) redirect("/dashboard");
  const org = m.organizations as unknown as { id: string; display_name: string; legal_name: string; base_currency: string };
  return { supabase, user, role: m.role as Role, org };
}
