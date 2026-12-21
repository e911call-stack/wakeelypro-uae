"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { showToast } from "@/components/ui/toast";
import { STAFF_ROLES, ROLE_LABELS } from "@/lib/admin/permissions";
import { Loader2, Save } from "lucide-react";

export function PromoteStaffForm({ candidates, isAr }: { candidates: any[]; isAr: boolean }) {
  const [userId, setUserId] = useState("");
  const [role, setRole] = useState("MODERATOR");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handlePromote = async () => {
    if (!userId) {
      showToast({ variant: "warning", title: isAr ? "اختر مستخدماً" : "Select a user" });
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/admin/staff/promote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, staffRole: role }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast({ variant: "danger", title: data.error ?? (isAr ? "فشل" : "Failed") });
        return;
      }
      showToast({ variant: "success", title: isAr ? "تمت الترقية" : "Promoted", description: data.message });
      router.push(`/admin/staff/${userId}`);
      router.refresh();
    } catch {
      showToast({ variant: "danger", title: isAr ? "خطأ" : "Error" });
    } finally {
      setLoading(false);
    }
  };

  if (candidates.length === 0) {
    return <p className="text-sm text-ink-400">{isAr ? "لا مستخدمون موثّقون متاحون للترقية." : "No verified users available for promotion."}</p>;
  }

  return (
    <div className="space-y-4">
      <div>
        <label className="mb-1 block text-sm font-medium text-ink-700">{isAr ? "المستخدم" : "User"}</label>
        <select
          value={userId}
          onChange={(e) => setUserId(e.target.value)}
          className="w-full rounded-md border border-ink-200 bg-white px-3 py-2 text-sm text-ink-900"
        >
          <option value="">{isAr ? "— اختر مستخدماً —" : "— Select a user —"}</option>
          {candidates.map((c) => (
            <option key={c.id} value={c.id}>{c.name} ({c.email ?? c.phone}) — {c.role}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-ink-700">{isAr ? "الدور الوظيفي" : "Staff Role"}</label>
        <select
          value={role}
          onChange={(e) => setRole(e.target.value)}
          className="w-full rounded-md border border-ink-200 bg-white px-3 py-2 text-sm text-ink-900"
        >
          {STAFF_ROLES.filter((r) => r !== "SUPER_ADMIN").map((r) => (
            <option key={r} value={r}>{isAr ? ROLE_LABELS[r]?.ar : ROLE_LABELS[r]?.en ?? r}</option>
          ))}
        </select>
      </div>
      <div className="flex justify-end">
        <Button onClick={handlePromote} disabled={loading || !userId} icon={loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}>
          {isAr ? "ترقية" : "Promote"}
        </Button>
      </div>
    </div>
  );
}
