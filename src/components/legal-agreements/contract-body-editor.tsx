"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Plus, Trash2 } from "lucide-react";
import type { AgreementSection } from "@/lib/legal-agreements/types";

/**
 * Super-Admin body editor: add/edit/remove legal sections (مواد) and
 * paragraphs. Used for template editing and draft-contract editing.
 * Tokens like {{partyA.companyName}} are plain text here — they are
 * substituted with the filled values at send/render time.
 */
export function ContractBodyEditor({
  value,
  onChange,
}: {
  value: AgreementSection[];
  onChange: (sections: AgreementSection[]) => void;
}) {
  const updateSection = (index: number, patch: Partial<AgreementSection>) =>
    onChange(value.map((s, i) => (i === index ? { ...s, ...patch } : s)));

  const updateParagraph = (si: number, pi: number, text: string) =>
    updateSection(si, {
      paragraphsAr: value[si].paragraphsAr.map((p, i) => (i === pi ? text : p)),
    });

  return (
    <div className="space-y-5">
      {value.map((section, si) => (
        <div key={si} className="rounded-xl border border-ink-200 bg-white p-4">
          <div className="mb-3 flex items-center gap-2">
            <Input
              value={section.headingAr}
              onChange={(e) => updateSection(si, { headingAr: e.target.value })}
              placeholder="عنوان المادة — مثال: المادة (23): … (اتركه فارغاً لصدر الاتفاقية)"
              className="font-bold"
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              title="حذف المادة"
              disabled={value.length <= 1}
              onClick={() => onChange(value.filter((_, i) => i !== si))}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
          <div className="space-y-2">
            {section.paragraphsAr.map((paragraph, pi) => (
              <div key={pi} className="flex items-start gap-2">
                <Textarea
                  value={paragraph}
                  rows={Math.min(8, Math.max(2, Math.ceil(paragraph.length / 90) || 2))}
                  onChange={(e) => updateParagraph(si, pi, e.target.value)}
                  placeholder="نص الفقرة… استخدم {{partyA.companyName}} لمتغيرات الطرفين"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  title="حذف الفقرة"
                  disabled={section.paragraphsAr.length <= 1}
                  onClick={() =>
                    updateSection(si, {
                      paragraphsAr: section.paragraphsAr.filter((_, i) => i !== pi),
                    })
                  }
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="mt-2"
            onClick={() =>
              updateSection(si, { paragraphsAr: [...section.paragraphsAr, ""] })
            }
          >
            <Plus className="me-1 h-4 w-4" /> إضافة فقرة
          </Button>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        onClick={() => onChange([...value, { headingAr: "", paragraphsAr: [""] }])}
      >
        <Plus className="me-1 h-4 w-4" /> إضافة مادة جديدة
      </Button>
    </div>
  );
}
