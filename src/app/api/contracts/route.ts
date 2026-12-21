import { NextResponse } from "next/server";
import { contractTemplates } from "@/lib/contracts/templates";

export async function GET() {
  const templates = contractTemplates.map((t) => ({
    slug: t.slug,
    nameAr: t.nameAr,
    nameEn: t.nameEn,
    descriptionAr: t.descriptionAr,
    descriptionEn: t.descriptionEn,
    category: t.category,
    riskLevel: t.riskLevel,
    icon: t.icon,
    version: t.version,
    legalBasisAr: t.legalBasisAr,
    legalBasisEn: t.legalBasisEn,
    fieldCount: t.fields.length,
    stepCount: Math.max(...t.fields.map((f) => f.stepNumber)),
  }));

  return NextResponse.json({ templates });
}
