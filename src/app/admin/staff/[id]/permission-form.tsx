"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { showToast } from "@/components/ui/toast";
import { PERMISSIONS, PERMISSION_LABELS } from "@/lib/admin/permissions";
import { Loader2, Plus, X } from "lucide-react";

export function StaffPermissionForm({ userId, currentOverrides, isAr }: { userId: string; currentOverrides: any[]; isAr: boolean }) {
  const [perm, setPerm] = useState<string>("");
  const [granted, setGranted] = useState(true);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleAdd = async () => {
    if (!perm) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/staff/${userId}/permissions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ permission: perm, granted }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast({ variant: "danger", title: data.error ?? (isAr ? "فشل" : "Failed") });
        return;
      }
      showToast({ variant: "success", title: isAr ? "تم" : "Done" });
      setPerm("");
      router.refresh();
    } catch {
      showToast({ variant: "danger", title: isAr ? "خطأ" : "Error" });
    } finally {
      setLoading(false);
    }
  };

  const handleRemove = async (permission: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/staff/${userId}/permissions?permission=${encodeURIComponent(permission)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        showToast({ variant: "success", title: isAr ? "تم الحذف" : "Removed" });
        router.refresh();
      }
    } catch {
      showToast({ variant: "danger", title: isAr ? "خطأ" : "Error" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      {currentOverrides.length > 0 && (
        <div className="space-y-2">
          <div className="text-xs font-medium uppercase tracking-wide text-ink-400">{isAr ? "التجاوزات الحالية" : "Current overrides"}</div>
          {currentOverrides.map((o: any) => (
            <div key={o.permission} className="flex items-center justify-between rounded-lg border border-ink-200 px-3 py-2 text-sm">
              <span className="text-ink-700">{isAr ? PERMISSION_LABELS[o.permission]?.ar : PERMISSION_LABELS[o.permission]?.en ?? o.permission}</span>
              <div className="flex items-center gap-2">
                <span className={`text-xs font-bold ${o.granted ? "text-emerald-600" : "text-rose-600"}`}>{o.granted ? (isAr ? "مصرّح" : "Granted") : (isAr ? "مرفوض" : "Denied")}</span>
                <button onClick={() => handleRemove(o.permission)} className="text-ink-400 hover:text-rose-600"><X className="h-4 w-4" /></button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center gap-2">
        <select
          value={perm}
          onChange={(e) => setPerm(e.target.value)}
          className="flex-1 rounded-md border border-ink-200 bg-white px-3 py-2 text-sm text-ink-900"
        >
          <option value="">{isAr ? "— اختر صلاحية —" : "— Select permission —"}</option>
          {Object.entries(PERMISSIONS).map(([key, p]) => (
            <option key={key} value={p}>{isAr ? PERMISSION_LABELS[p]?.ar : PERMISSION_LABELS[p]?.en ?? p}</option>
          ))}
        </select>
        <select
          value={granted ? "true" : "false"}
          onChange={(e) => setGranted(e.target.value === "true")}
          className="rounded-md border border-ink-200 bg-white px-3 py-2 text-sm text-ink-900"
        >
          <option value="true">{isAr ? "مصرّح" : "Grant"}</option>
          <option value="false">{isAr ? "مرفوض" : "Deny"}</option>
        </select>
        <Button size="sm" onClick={handleAdd} disabled={loading || !perm} icon={loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}>
          {isAr ? "إضافة" : "Add"}
        </Button>
      </div>
    </div>
  );
}
