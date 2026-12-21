"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";
import {showToast} from "@/components/ui/toast";
import {Loader2} from "lucide-react";

export function FeatureFlagToggle({ flagKey, enabled, isAr }: { flagKey: string; enabled: boolean; isAr: boolean }) {
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const toggle = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/settings/flags/${flagKey}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: !enabled }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast({ variant: "danger", title: data.error ?? (isAr ? "فشل" : "Failed") });
        return;
      }
      showToast({
        variant: "success",
        title: !enabled ? (isAr ? "مُفعّل" : "Enabled") : (isAr ? "مُعطّل" : "Disabled"),
      });
      router.refresh();
    } catch {
      showToast({ variant: "danger", title: isAr ? "خطأ" : "Error" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <button
      onClick={toggle}
      disabled={loading}
      className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors ${enabled ? "bg-brand-600" : "bg-ink-300"} disabled:opacity-50`}
    >
      {loading ? (
        <Loader2 className="absolute left-1/2 h-4 w-4 -translate-x-1/2 animate-spin text-white" />
      ) : (
        <span className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${enabled ? "translate-x-6" : "translate-x-1"}`} />
      )}
    </button>
  );
}
