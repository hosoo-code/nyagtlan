/** Maps raw PostgreSQL/Supabase errors from our RPCs to readable Mongolian messages. */
const MAP: [RegExp, string][] = [
  [/not balanced/i, "Журнал тэнцээгүй байна (дебет ≠ кредит)."],
  [/closed or entry date/i, "Мөчлөг хаагдсан эсвэл огноо мөчлөгөөс гадна байна."],
  [/outside the selected accounting period/i, "Огноо сонгосон мөчлөгт хамаарахгүй байна."],
  [/non-postable|inactive/i, "Идэвхгүй эсвэл бичилт хийх боломжгүй данс ашигласан байна."],
  [/counterparty is required/i, "Энэ данс харилцагч шаардана."],
  [/Insufficient permission/i, "Танд энэ үйлдэл хийх эрх байхгүй."],
  [/already been reversed/i, "Энэ журнал аль хэдийн буцаагдсан байна."],
  [/Only posted entries/i, "Зөвхөн батлагдсан журналыг буцаана."],
  [/draft journal entries/i, "Мөчлөгт ноорог журнал үлдсэн байна; эхлээд батлах эсвэл устгана уу."],
  [/at least one active owner/i, "Байгууллагад дор хаяж нэг идэвхтэй эзэмшигч байх ёстой."],
  [/No registered user/i, "Энэ имэйлээр бүртгэлтэй хэрэглэгч олдсонгүй."],
  [/duplicate key/i, "Ийм код/дугаар аль хэдийн бүртгэгдсэн байна."],
  [/overlaps/i, "Санхүүгийн жил өөр жилтэй давхцаж байна."]
];
export function friendlyError(message: string | undefined | null): string {
  const m = message ?? "";
  for (const [re, text] of MAP) if (re.test(m)) return text;
  return "Үйлдэл амжилтгүй боллоо. " + m;
}
