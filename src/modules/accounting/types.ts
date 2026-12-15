export type AccountType = "asset" | "liability" | "equity" | "revenue" | "expense";
export type NormalBalance = "debit" | "credit";

export type JournalLineInput = {
  accountId: string;
  description?: string;
  debit: string;
  credit: string;
};

export type JournalDraftInput = {
  organizationId: string;
  periodId: string;
  entryDate: string;
  description: string;
  currency: string;
  lines: JournalLineInput[];
};
