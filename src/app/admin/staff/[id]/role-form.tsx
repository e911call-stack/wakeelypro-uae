"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { showToast } from "@/components/ui/toast";
import { STAFF_ROLES, ROLE_LABELS } from "@/lib/admin/permissions";
import { Loader2, Save } from "lucide-react";

export function StaffRoleForm({ userId, currentRole, isAr }: { userId: string; currentRole: string | null; isAr: boolean }) {
  const [role, setRole] = useState<string>(currentRole ?? "ADMIN");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleSave = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/staff/${userId}/role`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ staffRole: role }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast({ variant: "danger", title: data.error ?? (isAr ? "فشل" : "Failed") });
        return;
      }
      showToast({ variant: "success", title: isAr ? "تم الحفظ" : "Saved", description: data.message });
      router.refresh();
    } catch {
      showToast({ variant: "danger", title: isAr ? "خطأ" : "Error" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex items-center gap-3">
      <select
        value={role}
        onChange={(e) => setRole(e.target.value)}
        className="flex-1 rounded-md border border-ink-200 bg-white px-3 py-2 text-sm text-ink-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
      >
        {STAFF_ROLES.map((r) => (
          <option key={r} value={r}>
            {isAr ? ROLE_LABELS[r]?.ar : ROLE_LABELS[r]?.en ?? r}
          </option>
        ))}
      </select>
      <Button onClick={handleSave} disabled={loading} icon={loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}>
        {isAr ? "حفظ" : "Save"}
      </Button>
    </div>
  );
}
