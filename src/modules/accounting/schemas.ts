import { z } from "zod";
import { AMOUNT_RE, toCents } from "@/lib/money";

const amount = z.string().regex(AMOUNT_RE, "Мөнгөн дүн буруу байна.");

export const journalLineSchema = z.object({
  accountId: z.string().uuid("Данс сонгоно уу."),
  partyId: z.string().uuid().optional().or(z.literal("")),
  description: z.string().max(500).optional(),
  debit: amount,
  credit: amount
});

export const journalDraftSchema = z.object({
  organizationId: z.string().uuid(),
  periodId: z.string().uuid("Мөчлөг сонгоно уу."),
  entryDate: z.string().date("Огноо буруу байна."),
  description: z.string().trim().min(1, "Утга бичнэ үү.").max(500),
  currency: z.string().length(3).default("MNT"),
  exchangeRate: z.string().regex(/^\d+(\.\d{1,8})?$/).default("1"),
  lines: z.array(journalLineSchema).min(2, "Хамгийн багадаа 2 мөр байна.")
}).superRefine((value, ctx) => {
  const debit = value.lines.reduce((sum, l) => sum + toCents(l.debit), 0);
  const credit = value.lines.reduce((sum, l) => sum + toCents(l.credit), 0);
  if (debit <= 0 || debit !== credit) {
    ctx.addIssue({ code: "custom", message: "Дебет ба кредит тэнцүү байх ёстой." });
  }
  for (const line of value.lines) {
    const d = toCents(line.debit), c = toCents(line.credit);
    if (!((d > 0 && c === 0) || (c > 0 && d === 0))) {
      ctx.addIssue({ code: "custom", message: "Мөр бүр зөвхөн дебет эсвэл кредиттэй байна." });
      break;
    }
  }
});
export type JournalDraftParsed = z.infer<typeof journalDraftSchema>;

export const accountSchema = z.object({
  code: z.string().trim().min(1).max(20),
  name: z.string().trim().min(1).max(200),
  accountType: z.enum(["asset", "liability", "equity", "revenue", "expense"]),
  normalBalance: z.enum(["debit", "credit"]),
  parentId: z.string().uuid().optional().or(z.literal("")),
  isHeader: z.boolean().default(false),
  requiresParty: z.boolean().default(false)
});

export const partySchema = z.object({
  partyCode: z.string().trim().min(1).max(30),
  partyType: z.enum(["customer", "supplier", "both"]),
  name: z.string().trim().min(1).max(200),
  registrationNumber: z.string().trim().max(50).optional(),
  taxNumber: z.string().trim().max(50).optional(),
  phone: z.string().trim().max(50).optional(),
  email: z.string().trim().email().optional().or(z.literal(""))
});
