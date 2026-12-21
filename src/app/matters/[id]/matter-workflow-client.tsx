"use client";

import {useState} from "react";
import {Badge} from "@/components/ui/badge";
import {Button} from "@/components/ui/button";
import {showToast} from "@/components/ui/toast";
import {CheckCircle2, Circle, Clock, Loader2, XCircle, AlertCircle, Plus} from "lucide-react";

interface WorkflowStep {
  id: string;
  sortOrder: number;
  nameAr: string;
  nameEn: string;
  status: string;
  completedAt: string | null;
  assignedToUserId: string | null;
  notesAr?: string | null;
  tasks: Array<{
    id: string;
    nameAr: string;
    nameEn: string;
    done: boolean;
    doneAt: string | null;
  }>;
  procedureStep?: {
    requiresDocumentUpload: boolean;
    requiresSignature: boolean;
    requiresNotary: boolean;
    estimatedHours: number | null;
    descriptionAr?: string | null;
  } | null;
}

interface Workflow {
  id: string;
  status: string;
  currentStepId: string | null;
  steps: WorkflowStep[];
}

interface Props {
  matterId: string;
  workflow: Workflow;
  canEdit: boolean;
}

const STATUS_LABELS_AR: Record<string, string> = {
  pending: "في الانتظار",
  in_progress: "قيد التنفيذ",
  blocked: "محظور",
  completed: "مكتمل",
  skipped: "تم تخطيه",
  failed: "فشل",
};

const STATUS_ICONS: Record<string, typeof Circle> = {
  pending: Circle,
  in_progress: Loader2,
  blocked: AlertCircle,
  completed: CheckCircle2,
  skipped: Circle,
  failed: XCircle,
};

export function MatterWorkflowClient({ matterId, workflow, canEdit }: Props) {
  const [steps, setSteps] = useState<WorkflowStep[]>(workflow.steps);
  const [currentStepId, setCurrentStepId] = useState<string | null>(workflow.currentStepId);
  const [workflowStatus, setWorkflowStatus] = useState<string>(workflow.status);
  const [advancing, setAdvancing] = useState(false);
  const [newTaskName, setNewTaskName] = useState<{ [stepId: string]: string }>({});

  async function advance() {
    setAdvancing(true);
    try {
      const res = await fetch(`/api/matters/${matterId}/workflow/advance`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? "advance failed");
      }
      const data = await res.json();
      if (data.workflowStatus === "completed") {
        setWorkflowStatus("completed");
        setCurrentStepId(null);
        setSteps((prev) => prev.map((s) => ({ ...s, status: s.status === "in_progress" ? "completed" : s.status, completedAt: s.status === "in_progress" ? new Date().toISOString() : s.completedAt })));
        showToast({ variant: "success", title: "اكتملت جميع الخطوات!" });
      } else if (data.currentStepId) {
        setCurrentStepId(data.currentStepId);
        setWorkflowStatus("in_progress");
        setSteps((prev) => prev.map((s) => {
          if (s.id === currentStepId) return { ...s, status: "completed", completedAt: new Date().toISOString() };
          if (s.id === data.currentStepId) return { ...s, status: "in_progress" };
          return s;
        }));
        showToast({ variant: "success", title: "تم الانتقال إلى الخطوة التالية" });
      }
    } catch (e) {
      showToast({ variant: "danger", title: e instanceof Error ? e.message : "فشل التقديم" });
    } finally {
      setAdvancing(false);
    }
  }

  async function toggleTask(stepId: string, taskId: string, currentDone: boolean) {
    if (!canEdit) return;
    try {
      // Optimistic update
      setSteps((prev) => prev.map((s) =>
        s.id === stepId
          ? { ...s, tasks: s.tasks.map((t) => t.id === taskId ? { ...t, done: !currentDone, doneAt: !currentDone ? new Date().toISOString() : null } : t) }
          : s
      ));

      // For now, we use the step PATCH endpoint to update notes; tasks don't have a dedicated toggle endpoint yet
      // (M4 task toggle would be a separate endpoint — for now, tasks are display-only with create-only)
      // TODO: add PATCH /api/matters/[id]/steps/[stepId]/tasks/[taskId] for toggle
      showToast({ variant: "info", title: "سيتم تفعيل تبديل المهام في التحديث القادم" });
    } catch {
      showToast({ variant: "danger", title: "فشل تحديث المهمة" });
    }
  }

  async function addTask(stepId: string) {
    if (!canEdit) return;
    const name = newTaskName[stepId]?.trim();
    if (!name) return;
    try {
      const res = await fetch(`/api/matters/${matterId}/steps/${stepId}/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nameAr: name, nameEn: name }),
      });
      if (!res.ok) throw new Error("add task failed");
      const data = await res.json();
      setSteps((prev) => prev.map((s) =>
        s.id === stepId ? { ...s, tasks: [...s.tasks, data.task] } : s
      ));
      setNewTaskName({ ...newTaskName, [stepId]: "" });
      showToast({ variant: "success", title: "تمت إضافة المهمة" });
    } catch {
      showToast({ variant: "danger", title: "فشل إضافة المهمة" });
    }
  }

  const currentStep = steps.find((s) => s.id === currentStepId);
  const isCompleted = workflowStatus === "completed";

  return (
    <div className="space-y-4">
      {/* Advance button */}
      {canEdit && !isCompleted && (
        <div className="flex justify-end">
          <Button
            onClick={advance}
            loading={advancing}
            icon={<CheckCircle2 className="h-4 w-4" />}
          >
            {currentStep ? "إكمال الخطوة الحالية والانتقال للتالية" : "بدء الإجراء"}
          </Button>
        </div>
      )}

      {isCompleted && (
        <div className="rounded-lg bg-emerald-50 p-3 text-center text-sm font-semibold text-emerald-700">
          <CheckCircle2 className="mx-auto mb-1 h-6 w-6" />
          اكتمل سير العمل — تم إنجاز جميع الخطوات بنجاح
        </div>
      )}

      {/* Steps timeline */}
      <ol className="space-y-3">
        {steps.map((step, _idx) => {
          const Icon = STATUS_ICONS[step.status] ?? Circle;
          const isCurrent = step.id === currentStepId;
          return (
            <li
              key={step.id}
              className={`rounded-xl border p-3 transition-colors ${
                isCurrent ? "border-brand-300 bg-brand-50" : "border-ink-200"
              }`}
            >
              <div className="flex items-start gap-3">
                <div className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full ${
                  step.status === "completed" ? "bg-emerald-100 text-emerald-700" :
                  isCurrent ? "bg-brand-100 text-brand-700" :
                  "bg-ink-100 text-ink-500"
                }`}>
                  <Icon className={`h-4 w-4 ${step.status === "in_progress" ? "animate-spin" : ""}`} />
                </div>
                <div className="flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-xs text-ink-400">#{step.sortOrder}</span>{" "}
                      <span className="font-semibold text-ink-900">{step.nameAr}</span>
                    </div>
                    <Badge tone={step.status === "completed" ? "success" : isCurrent ? "info" : "neutral"}>
                      {STATUS_LABELS_AR[step.status] ?? step.status}
                    </Badge>
                  </div>

                  {step.procedureStep?.descriptionAr && (
                    <p className="mt-1 text-xs text-ink-500">{step.procedureStep.descriptionAr}</p>
                  )}

                  {step.procedureStep && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {step.procedureStep.requiresDocumentUpload && (
                        <Badge variant="neutral">رفع مستند</Badge>
                      )}
                      {step.procedureStep.requiresSignature && (
                        <Badge variant="neutral">توقيع</Badge>
                      )}
                      {step.procedureStep.requiresNotary && (
                        <Badge variant="neutral">توثيق</Badge>
                      )}
                      {step.procedureStep.estimatedHours && (
                        <span className="text-xs text-ink-400">
                          <Clock className="inline h-3 w-3" /> ~{Math.round(step.procedureStep.estimatedHours / 24)}ي
                        </span>
                      )}
                    </div>
                  )}

                  {step.completedAt && (
                    <p className="mt-1 text-xs text-ink-400">
                      اكتملت: {new Date(step.completedAt).toLocaleDateString("ar")}
                    </p>
                  )}

                  {/* Tasks checklist */}
                  {step.tasks.length > 0 && (
                    <ul className="mt-2 space-y-1">
                      {step.tasks.map((task) => (
                        <li key={task.id} className="flex items-center gap-2 text-xs">
                          <button
                            onClick={() => toggleTask(step.id, task.id, task.done)}
                            disabled={!canEdit}
                            className="flex h-4 w-4 items-center justify-center rounded border border-ink-300 hover:bg-ink-50 disabled:opacity-50"
                          >
                            {task.done && <CheckCircle2 className="h-3 w-3 text-emerald-600" />}
                          </button>
                          <span className={task.done ? "text-ink-400 line-through" : "text-ink-700"}>
                            {task.nameAr}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {/* Add task input (only on current step + canEdit) */}
                  {canEdit && isCurrent && !isCompleted && (
                    <div className="mt-2 flex gap-1">
                      <input
                        type="text"
                        value={newTaskName[step.id] ?? ""}
                        onChange={(e) => setNewTaskName({ ...newTaskName, [step.id]: e.target.value })}
                        onKeyDown={(e) => { if (e.key === "Enter") addTask(step.id); }}
                        placeholder="أضف مهمة..."
                        className="flex-1 rounded border border-ink-200 px-2 py-1 text-xs"
                      />
                      <Button size="sm" variant="ghost" onClick={() => addTask(step.id)} icon={<Plus className="h-3 w-3" />}>
                        إضافة
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      {steps.length === 0 && (
        <p className="py-4 text-center text-sm text-ink-500">
          لا توجد خطوات في سير العمل. {canEdit && "يمكنك البدء بالضغط على زر 'بدء الإجراء' أعلاه."}
        </p>
      )}
    </div>
  );
}
