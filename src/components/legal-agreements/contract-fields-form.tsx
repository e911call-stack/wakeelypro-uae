"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type {
  AgreementFieldDef,
  AgreementFieldValues,
} from "@/lib/legal-agreements/types";

/**
 * Fillable party-variable form, generated from the template definition.
 * Grouped: الفريق الأول (بيانات الطرف + بيانات الموقّع) / الفريق الثاني.
 */
export function ContractFieldsForm({
  fields,
  values,
  onChange,
}: {
  fields: AgreementFieldDef[];
  values: AgreementFieldValues;
  onChange: (values: AgreementFieldValues) => void;
}) {
  const set = (key: string, value: string) =>
    onChange({ ...values, [key]: value });

  const groups: Array<{
    title: string;
    defs: AgreementFieldDef[];
  }> = [
    { title: "الفريق الأول — بيانات الطرف", defs: fields.filter((f) => f.party === "A" && f.group === "party") },
    { title: "الفريق الأول — الموقّع المفوّض", defs: fields.filter((f) => f.party === "A" && f.group === "signer") },
    { title: "الفريق الثاني — بيانات الطرف", defs: fields.filter((f) => f.party === "B" && f.group === "party") },
    { title: "الفريق الثاني — الموقّع المفوّض", defs: fields.filter((f) => f.party === "B" && f.group === "signer") },
  ];

  return (
    <div className="space-y-6">
      {groups.map(
        (group) =>
          group.defs.length > 0 && (
            <fieldset key={group.title} className="space-y-3">
              <legend className="text-sm font-bold text-ink-900">{group.title}</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {group.defs.map((def) => (
                  <div key={def.key} className="space-y-1.5">
                    <Label htmlFor={def.key}>
                      {def.labelAr}
                      {def.required && <span className="text-red-500"> *</span>}
                    </Label>
                    <Input
                      id={def.key}
                      type={def.type === "email" ? "email" : def.type === "tel" ? "tel" : "text"}
                      dir={def.type === "email" || def.type === "tel" ? "ltr" : undefined}
                      value={values[def.key] ?? ""}
                      placeholder={def.placeholderAr}
                      onChange={(e) => set(def.key, e.target.value)}
                    />
                  </div>
                ))}
              </div>
            </fieldset>
          ),
      )}
    </div>
  );
}
