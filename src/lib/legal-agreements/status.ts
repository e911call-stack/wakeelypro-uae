/** Status labels shared by admin UI, signing page and emails. */
export const DISPATCH_STATUS_LABELS: Record<
  string,
  { ar: string; en: string; badgeClass: string }
> = {
  DRAFT: { ar: "مسودة", en: "Draft", badgeClass: "bg-ink-100 text-ink-700" },
  SENT: { ar: "مُرسَلة", en: "Sent", badgeClass: "bg-blue-100 text-blue-700" },
  VIEWED: { ar: "تمت مشاهدتها", en: "Viewed", badgeClass: "bg-violet-100 text-violet-700" },
  PARTIALLY_SIGNED: { ar: "بانتظار الطرف الآخر", en: "Awaiting other party", badgeClass: "bg-amber-100 text-amber-800" },
  SIGNED: { ar: "موقّعة ومختومة", en: "Signed & sealed", badgeClass: "bg-emerald-100 text-emerald-700" },
  EXPIRED: { ar: "منتهية الصلاحية", en: "Expired", badgeClass: "bg-red-100 text-red-700" },
  REVOKED: { ar: "ملغاة", en: "Revoked", badgeClass: "bg-red-100 text-red-700" },
  DECLINED: { ar: "مرفوضة التوقيع", en: "Declined", badgeClass: "bg-red-100 text-red-700" },
};

export const EVENT_LABELS: Record<string, { ar: string; en: string }> = {
  CREATED: { ar: "تم إنشاء المسودة", en: "Draft created" },
  UPDATED: { ar: "تم تعديل المسودة", en: "Draft edited" },
  SENT: { ar: "أُرسلت إلى الطرفين", en: "Sent to both parties" },
  RESENT: { ar: "أعيد إرسالها بروابط جديدة", en: "Resent with fresh links" },
  VIEWED: { ar: "اطّلع عليها الموقّع", en: "Viewed by signer" },
  OTP_REQUESTED: { ar: "طلب رمز التحقق", en: "OTP requested" },
  OTP_VERIFIED: { ar: "ثبت ملكية البريد (OTP)", en: "Email ownership verified" },
  SIGNED: { ar: "تم التوقيع إلكترونياً", en: "Signed electronically" },
  DECLINED: { ar: "رُفض التوقيع", en: "Signing declined" },
  EXPIRED: { ar: "انتهت صلاحية روابط التوقيع", en: "Signing links expired" },
  REVOKED: { ar: "ألغاها المدير العام", en: "Revoked by Super Admin" },
  SIGNED_PDF_GENERATED: { ar: "صُدّرت النسخة الموقعة المختومة", en: "Sealed signed PDF generated" },
  ANNEX_CREATED: { ar: "أُنشئ ملحق تعديلي مرتبط", en: "Linked annex created" },
  EMAIL_FAILED: { ar: "فشل توصيل البريد", en: "Email delivery failed" },
};
