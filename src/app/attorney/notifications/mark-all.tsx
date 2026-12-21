"use client";
import {useRouter} from "next/navigation";
import {Button} from "@/components/ui/button";
import {showToast} from "@/components/ui/toast";
import {useState} from "react";
import {CheckCheck} from "lucide-react";

export function NotificationMarkAll({ isAr }: { userId: string; isAr: boolean }) {
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const handleMarkAll = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/attorney/notifications/mark-all-read`, { method: "POST" });
      if (res.ok) { showToast({ variant: "success", title: isAr ? "تم" : "Done" }); router.refresh(); }
    } catch { showToast({ variant: "danger", title: isAr ? "خطأ" : "Error" }); }
    finally { setLoading(false); }
  };
  return <Button size="sm" variant="outline" onClick={handleMarkAll} disabled={loading} icon={<CheckCheck className="h-4 w-4" />}>{isAr ? "تعليم الكل كمقروء" : "Mark all read"}</Button>;
}
