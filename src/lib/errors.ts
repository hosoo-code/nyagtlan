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
  [/Only draft entries can be edited/i, "Зөвхөн ноорог журналыг засна."],
  [/already closed/i, "Санхүүгийн жил аль хэдийн хаагдсан байна."],
  [/Fiscal year still has draft/i, "Жилд ноорог журнал үлдсэн байна; эхлээд батлах эсвэл устгана уу."],
  [/retained earnings/i, "Хуримтлагдсан ашгийн данс (5020) идэвхтэй, бичилт хийх боломжтой байх ёстой."],
  [/No revenue or expense activity/i, "Хаах орлого, зардлын гүйлгээ алга."],
  [/last period of the year/i, "Жилийн сүүлийн мөчлөг нээлттэй байх ёстой."],
  [/later fiscal year is closed/i, "Хожуу жил хаагдсан байна; түүнийг эхлээд нээнэ үү."],
  [/Only an owner or admin/i, "Зөвхөн эзэмшигч эсвэл админ энэ үйлдлийг хийнэ."],
  [/chart_cash_only/i, "Зөвхөн бичилт хийдэг хөрөнгийн данс мөнгөн хөрөнгө байж болно."],
  [/overlaps/i, "Санхүүгийн жил өөр жилтэй давхцаж байна."]
];
export function friendlyError(message: string | undefined | null): string {
  const m = message ?? "";
  for (const [re, text] of MAP) if (re.test(m)) return text;
  return "Үйлдэл амжилтгүй боллоо. " + m;
}
