"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { showToast } from "@/components/ui/toast";
import { Loader2, Save, Pencil } from "lucide-react";

export function SettingEditForm({ setting, isAr }: { setting: any; isAr: boolean }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(setting.value);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleSave = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/settings/values/${setting.key}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ value }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast({ variant: "danger", title: data.error ?? (isAr ? "فشل" : "Failed") });
        return;
      }
      showToast({ variant: "success", title: isAr ? "تم الحفظ" : "Saved" });
      setEditing(false);
      router.refresh();
    } catch {
      showToast({ variant: "danger", title: isAr ? "خطأ" : "Error" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex items-center justify-between px-4 py-3">
      <div className="flex-1">
        <div className="text-sm font-semibold text-ink-900">{setting.label}</div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-ink-400">{setting.key}</span>
          {editing ? (
            <Input value={value} onChange={(e) => setValue(e.target.value)} className="h-7 max-w-[200px] text-xs" />
          ) : (
            <span className="text-sm text-ink-700">{setting.value}</span>
          )}
        </div>
        {setting.description && <div className="mt-0.5 text-xs text-ink-400">{setting.description}</div>}
      </div>
      <div>
        {editing ? (
          <div className="flex items-center gap-1">
            <Button size="sm" variant="ghost" onClick={() => { setEditing(false); setValue(setting.value); }}>{isAr ? "إلغاء" : "Cancel"}</Button>
            <Button size="sm" onClick={handleSave} disabled={loading} icon={loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}>{isAr ? "حفظ" : "Save"}</Button>
          </div>
        ) : (
          <Button size="sm" variant="ghost" onClick={() => setEditing(true)} icon={<Pencil className="h-3.5 w-3.5" />}>{isAr ? "تعديل" : "Edit"}</Button>
        )}
      </div>
    </div>
  );
}
