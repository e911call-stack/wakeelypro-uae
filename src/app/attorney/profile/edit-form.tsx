"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/input";
import { showToast } from "@/components/ui/toast";
import { Loader2, Save } from "lucide-react";

export function ProfileEditForm({ profile, isAr }: { profile: any; isAr: boolean }) {
  const bio = typeof profile.bio === "object" && profile.bio ? profile.bio : { ar: "", en: "" };
  const [specialties, setSpecialties] = useState(profile.specialties.join(", "));
  const [cities, setCities] = useState(profile.cities.join(", "));
  const [hourlyRate, setHourlyRate] = useState(String(profile.hourlyRate));
  const [yearsExperience, setYearsExperience] = useState(String(profile.yearsExperience));
  const [bioAr, setBioAr] = useState(bio.ar || "");
  const [bioEn, setBioEn] = useState(bio.en || "");
  const [isAvailable, setIsAvailable] = useState(profile.isAvailable);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleSave = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/attorney/profile`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          specialties: specialties.split(",").map((s: string) => s.trim()).filter(Boolean),
          cities: cities.split(",").map((s: string) => s.trim()).filter(Boolean),
          hourlyRate: parseInt(hourlyRate, 10) || 0,
          yearsExperience: parseInt(yearsExperience, 10) || 0,
          bio: { ar: bioAr, en: bioEn },
          isAvailable,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { showToast({ variant: "danger", title: data.error ?? (isAr ? "فشل" : "Failed") }); return; }
      showToast({ variant: "success", title: isAr ? "تم الحفظ" : "Saved" });
      router.refresh();
    } catch { showToast({ variant: "danger", title: isAr ? "خطأ" : "Error" }); }
    finally { setLoading(false); }
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={isAr ? "التخصصات (مفصولة بفواصل)" : "Specialties (comma-separated)"}><Input value={specialties} onChange={(e) => setSpecialties(e.target.value)} /></Field>
        <Field label={isAr ? "المدن (مفصولة بفواصل)" : "Cities (comma-separated)"}><Input value={cities} onChange={(e) => setCities(e.target.value)} /></Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={isAr ? "السعر/ساعة (درهم)" : "Hourly Rate (AED)"}><Input type="number" value={hourlyRate} onChange={(e) => setHourlyRate(e.target.value)} /></Field>
        <Field label={isAr ? "سنوات الخبرة" : "Years Experience"}><Input type="number" value={yearsExperience} onChange={(e) => setYearsExperience(e.target.value)} /></Field>
      </div>
      <Field label={isAr ? "السيرة الذاتية (عربي)" : "Biography (Arabic)"}><textarea value={bioAr} onChange={(e) => setBioAr(e.target.value)} rows={4} className="w-full rounded-md border border-ink-200 bg-white px-3 py-2 text-sm text-ink-900" /></Field>
      <Field label={isAr ? "السيرة الذاتية (إنجليزي)" : "Biography (English)"}><textarea value={bioEn} onChange={(e) => setBioEn(e.target.value)} rows={4} dir="ltr" className="w-full rounded-md border border-ink-200 bg-white px-3 py-2 text-sm text-ink-900" /></Field>
      <div className="flex items-center gap-2">
        <input type="checkbox" id="isAvailable" checked={isAvailable} onChange={(e) => setIsAvailable(e.target.checked)} className="h-4 w-4 rounded border-ink-300" />
        <label htmlFor="isAvailable" className="text-sm text-ink-700">{isAr ? "متاح لاستقبال الطلبات" : "Available for new inquiries"}</label>
      </div>
      <div className="flex justify-end"><Button onClick={handleSave} disabled={loading} icon={loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}>{isAr ? "حفظ" : "Save"}</Button></div>
    </div>
  );
}
