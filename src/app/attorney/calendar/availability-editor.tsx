"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";
import {Button} from "@/components/ui/button";
import {showToast} from "@/components/ui/toast";
import {Loader2, Plus} from "lucide-react";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const DAYS_AR = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

export function AvailabilityEditor({ lawyerId, isAr }: { lawyerId: string; existingSlots: any[]; isAr: boolean }) {
  const [day, setDay] = useState("1");
  const [start, setStart] = useState("09:00");
  const [end, setEnd] = useState("17:00");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleAdd = async () => {
    setLoading(true);
    try {
      const startMin = parseInt(start.split(":")[0]) * 60 + parseInt(start.split(":")[1]);
      const endMin = parseInt(end.split(":")[0]) * 60 + parseInt(end.split(":")[1]);
      if (endMin <= startMin) { showToast({ variant: "warning", title: isAr ? "وقت النهاية يجب أن يكون بعد البداية" : "End time must be after start time" }); return; }
      const res = await fetch(`/api/attorney/availability`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lawyerId, dayOfWeek: parseInt(day), startMinutes: startMin, endMinutes: endMin }),
      });
      if (!res.ok) { showToast({ variant: "danger", title: isAr ? "فشل" : "Failed" }); return; }
      showToast({ variant: "success", title: isAr ? "تمت الإضافة" : "Added" });
      router.refresh();
    } catch { showToast({ variant: "danger", title: isAr ? "خطأ" : "Error" }); }
    finally { setLoading(false); }
  };

  return (
    <div className="flex flex-wrap items-end gap-2">
      <div>
        <label className="mb-1 block text-xs font-medium text-ink-600">{isAr ? "اليوم" : "Day"}</label>
        <select value={day} onChange={(e) => setDay(e.target.value)} className="rounded-md border border-ink-200 bg-white px-3 py-2 text-sm">
          {DAYS.map((d, i) => <option key={i} value={i}>{isAr ? DAYS_AR[i] : d}</option>)}
        </select>
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-ink-600">{isAr ? "البداية" : "Start"}</label>
        <input type="time" value={start} onChange={(e) => setStart(e.target.value)} className="rounded-md border border-ink-200 bg-white px-3 py-2 text-sm" />
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-ink-600">{isAr ? "النهاية" : "End"}</label>
        <input type="time" value={end} onChange={(e) => setEnd(e.target.value)} className="rounded-md border border-ink-200 bg-white px-3 py-2 text-sm" />
      </div>
      <Button size="sm" onClick={handleAdd} disabled={loading} icon={loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}>{isAr ? "إضافة" : "Add"}</Button>
    </div>
  );
}
