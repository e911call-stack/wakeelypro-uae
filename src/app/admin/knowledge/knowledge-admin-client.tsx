"use client";

import { useState, useEffect, useCallback } from "react";

interface JobCount {
  status: string;
  count: number;
}

interface Job {
  id: string;
  topic: string | null;
  proposedQuestion: string | null;
  status: string;
  qualityLevel: string | null;
  reviewStatus: string | null;
  createdAt: string;
  source: { id: string; title: string; sourceType: string } | null;
  section: { articleNumber: string | null; heading: string | null } | null;
}

interface Props {
  initialJobCounts: JobCount[];
  gapCount: number;
  impactCount: number;
}

const STATUS_COLORS: Record<string, string> = {
  pending: "bg-yellow-100 text-yellow-800",
  running: "bg-blue-100 text-blue-800",
  completed: "bg-green-100 text-green-800",
  failed: "bg-red-100 text-red-800",
  cancelled: "bg-gray-100 text-gray-800",
};

export default function KnowledgeAdminClient({ initialJobCounts, gapCount, impactCount }: Props) {
  const [activeTab, setActiveTab] = useState<"queue" | "gaps" | "impact">("queue");
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);

  const loadJobs = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/knowledge/jobs");
      if (res.ok) {
        const data = await res.json();
        setJobs(data.jobs);
      }
    } catch (err) {
      console.error("Failed to load jobs:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadJobs(); }, [loadJobs]);

  const handleAction = async (jobId: string, action: string) => {
    try {
      const res = await fetch("/api/admin/knowledge/jobs", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId, action }),
      });
      if (res.ok) {
        loadJobs();
      }
    } catch (err) {
      console.error("Action failed:", err);
    }
  };

  return (
    <div className="space-y-6" dir="rtl">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold">مكتبة المعرفة القانونية بالذكاء الاصطناعي</h1>
        <p className="text-gray-600 mt-1">إدارة محتوى الأسئلة والأجوبة القانونية المُنشأة بالذكاء الاصطناعي</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-lg border p-4">
          <div className="text-sm text-gray-500">وظائف قيد الانتظار</div>
          <div className="text-2xl font-bold mt-1">
            {initialJobCounts.find((j) => j.status === "pending")?.count ?? 0}
          </div>
        </div>
        <div className="bg-white rounded-lg border p-4">
          <div className="text-sm text-gray-500">فجوات معرفية</div>
          <div className="text-2xl font-bold mt-1">{gapCount}</div>
        </div>
        <div className="bg-white rounded-lg border p-4">
          <div className="text-sm text-gray-500">تأثيرات التغيير المعلقة</div>
          <div className="text-2xl font-bold mt-1">{impactCount}</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b">
        <div className="flex gap-4">
          {[
            { key: "queue", label: "طابور التوليد" },
            { key: "gaps", label: "الفجوات المعرفية" },
            { key: "impact", label: "تحليل التأثير" },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key as typeof activeTab)}
              className={`pb-2 px-1 text-sm font-medium border-b-2 transition-colors ${
                activeTab === tab.key
                  ? "border-blue-600 text-blue-600"
                  : "border-transparent text-gray-500 hover:text-gray-700"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      {activeTab === "queue" && (
        <div className="space-y-3">
          {loading ? (
            <div className="text-center py-8 text-gray-500">جاري التحميل...</div>
          ) : jobs.length === 0 ? (
            <div className="text-center py-8 text-gray-500">لا توجد وظائف</div>
          ) : (
            jobs.map((job) => (
              <div key={job.id} className="bg-white rounded-lg border p-4 space-y-2">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="font-medium truncate">
                      {job.proposedQuestion || "(لا يوجد سؤال بعد)"}
                    </div>
                    <div className="text-sm text-gray-500 mt-1">
                      {job.source?.title} {job.section?.articleNumber ? `— المادة ${job.section.articleNumber}` : ""}
                    </div>
                  </div>
                  <span className={`text-xs px-2 py-1 rounded-full ${STATUS_COLORS[job.status] ?? "bg-gray-100"}`}>
                    {job.status}
                  </span>
                </div>
                {job.status === "completed" && (
                  <div className="flex gap-2 pt-2 border-t">
                    <button
                      onClick={() => handleAction(job.id, "approve")}
                      className="text-xs bg-green-600 text-white px-3 py-1 rounded hover:bg-green-700"
                    >
                      موافقة ونشر
                    </button>
                    <button
                      onClick={() => handleAction(job.id, "reject")}
                      className="text-xs bg-red-600 text-white px-3 py-1 rounded hover:bg-red-700"
                    >
                      رفض
                    </button>
                    <button
                      onClick={() => handleAction(job.id, "regenerate")}
                      className="text-xs bg-blue-600 text-white px-3 py-1 rounded hover:bg-blue-700"
                    >
                      إعادة التوليد
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === "gaps" && (
        <div className="text-center py-8 text-gray-500">
          <p>الفجوات المعرفية تُسجّل تلقائياً من عمليات البحث التي لا تجد إجابات كافية.</p>
          <p className="mt-2">استخدم واجهة إدارة المصادر القانونية لتوليد محتوى جديد.</p>
        </div>
      )}

      {activeTab === "impact" && (
        <div className="text-center py-8 text-gray-500">
          <p>يتم إنشاء سجلات التأثير عند تغيير المصادر القانونية.</p>
          <p className="mt-2">الأسئلة المتأثرة تُعلّم تلقائياً بحاجة للمراجعة.</p>
        </div>
      )}
    </div>
  );
}
