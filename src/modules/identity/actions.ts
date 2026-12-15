"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { friendlyError } from "@/lib/errors";

const back = (path: string, error: string): never => redirect(`${path}?error=${encodeURIComponent(error)}`);

export async function createOrganizationAction(formData: FormData) {
  const parsed = z.object({
    legalName: z.string().trim().min(1, "Хуулийн нэр бичнэ үү."),
    displayName: z.string().trim().min(1, "Товч нэр бичнэ үү."),
    registrationNumber: z.string().trim().optional(),
    taxNumber: z.string().trim().optional(),
    fiscalYear: z.coerce.number().int().min(2000).max(2100)
  }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return back("/dashboard", parsed.error.issues[0].message);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_organization", {
    p_legal_name: parsed.data.legalName, p_display_name: parsed.data.displayName,
    p_registration_number: parsed.data.registrationNumber || null,
    p_tax_registration_number: parsed.data.taxNumber || null,
    p_base_currency: "MNT", p_fiscal_year: parsed.data.fiscalYear
  });
  if (error) return back("/dashboard", friendlyError(error.message));
  redirect(`/o/${data}`);
}

export async function addMemberAction(orgId: string, formData: FormData) {
  const parsed = z.object({
    email: z.string().trim().email("Имэйл буруу байна."),
    role: z.enum(["owner", "admin", "accountant", "operator", "viewer"])
  }).safeParse(Object.fromEntries(formData));
  const path = `/o/${orgId}/members`;
  if (!parsed.success) return back(path, parsed.error.issues[0].message);
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_member", { p_org: orgId, p_email: parsed.data.email, p_role: parsed.data.role });
  if (error) return back(path, friendlyError(error.message));
  revalidatePath(path);
}

export async function setMemberAction(orgId: string, userId: string, formData: FormData) {
  const role = z.enum(["owner", "admin", "accountant", "operator", "viewer"]).parse(formData.get("role"));
  const active = formData.get("active") === "on";
  const path = `/o/${orgId}/members`;
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_member", { p_org: orgId, p_user: userId, p_role: role, p_active: active });
  if (error) return back(path, friendlyError(error.message));
  revalidatePath(path);
}
