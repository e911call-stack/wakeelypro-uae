"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { showToast } from "@/components/ui/toast";
import { Scale, Loader2 } from "lucide-react";

interface AssignableLawyer {
  id: string;
  name: string;
  barNumber: string;
  rating: number;
  verified: boolean;
}

interface AssignCaseFormProps {
  caseId: string;
  lawyers: AssignableLawyer[];
  isAr: boolean;
  reassign?: boolean;
}

/**
 * Inline form for assigning (or reassigning) a case to a lawyer.
 * Calls POST /api/admin/cases/[id]/assign with { lawyerId }.
 * Refreshes the page on success.
 */
export function AssignCaseForm({ caseId, lawyers, isAr, reassign }: AssignCaseFormProps) {
  const [lawyerId, setLawyerId] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleAssign = async () => {
    if (!lawyerId) {
      showToast({
        variant: "warning",
        title: isAr ? "اختر محامياً" : "Select a lawyer",
      });
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/cases/${caseId}/assign`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lawyerId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast({
          variant: "danger",
          title: data.error ?? (isAr ? "فشل الإسناد" : "Assignment failed"),
        });
        return;
      }
      showToast({
        variant: "success",
        title: isAr ? "تم الإسناد" : "Assigned",
        description: data.message,
      });
      router.refresh();
    } catch {
      showToast({ variant: "danger", title: isAr ? "خطأ في الشبكة" : "Network error" });
    } finally {
      setLoading(false);
    }
  };

  if (lawyers.length === 0) {
    return (
      <p className="text-sm text-ink-400">
        {isAr ? "لا محامون متاحون للإسناد." : "No lawyers available for assignment."}
      </p>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <select
        value={lawyerId}
        onChange={(e) => setLawyerId(e.target.value)}
        className="flex-1 rounded-md border border-ink-200 bg-white px-3 py-1.5 text-sm text-ink-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
      >
        <option value="">{isAr ? "— اختر محامياً —" : "— Select a lawyer —"}</option>
        {lawyers.map((l) => (
          <option key={l.id} value={l.id}>
            {l.name} — {l.barNumber} ({l.rating.toFixed(1)}★)
          </option>
        ))}
      </select>
      <Button
        size="sm"
        onClick={handleAssign}
        disabled={loading || !lawyerId}
        icon={loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Scale className="h-4 w-4" />}
      >
        {reassign
          ? (isAr ? "إعادة إسناد" : "Reassign")
          : (isAr ? "إسناد" : "Assign")}
      </Button>
    </div>
  );
}
