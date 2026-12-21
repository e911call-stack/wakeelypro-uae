"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useLocale } from "@/lib/locale-provider";
import { useSession } from "@/lib/session-provider";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { showToast } from "@/components/ui/toast";
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  MessageSquareQuote,
  FileText,
  Gavel,
} from "lucide-react";

interface ConsultationData {
  id: string;
  analysisId: string;
  status: string;
  question?: string;
  attorneyNotes?: string;
  roundNumber: number;
  lawyerId?: string;
  createdAt: string;
}

interface AnalysisData {
  id: string;
  documentTitle: string;
  documentType: string;
  summary?: string;
  lawyerScore?: string;
  rights?: string[];
  obligations?: string[];
  risks?: { text: string; severity: string }[];
}

const STATUS_TONE: Record<string, "warning" | "info" | "success"> = {
  REQUESTED: "warning",
  PAID: "info",
  ASSIGNED: "info",
  COMPLETED: "success",
};

export default function ConsultationReplyPage() {
  const { locale } = useLocale();
  const { user } = useSession();
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const id = params.id;
  const t = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const [consultation, setConsultation] = useState<ConsultationData | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisData | null>(null);
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState<"assign" | "complete" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isAuthorized = user?.role === "ADMIN" || user?.role === "LAWYER";

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/consultations/${id}`);
      if (res.status === 401) {
        router.push(`/auth/login?redirect=/dashboard/lawyer/consultation/${id}`);
        return;
      }
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j?.error ?? `HTTP ${res.status}`);
      }
      const data = (await res.json()) as ConsultationData;
      setConsultation(data);

      // Fetch the linked analysis for context (best-effort)
      if (data.analysisId) {
        try {
          const ar = await fetch(`/api/analyses/${data.analysisId}`);
          if (ar.ok) {
            const aj = await ar.json();
            setAnalysis(aj.analysis ?? null);
          }
        } catch {
          /* non-fatal */
        }
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, [id, router]);

  useEffect(() => {
    if (isAuthorized) load();
  }, [load, isAuthorized]);

  // Assign the consultation to the current lawyer (admin uses a separate admin flow,
  // but lawyers can self-assign from here for convenience)
  const handleAssign = async () => {
    if (!consultation) return;
    setSubmitting("assign");
    try {
      const res = await fetch(`/api/admin/consultations/${consultation.id}/assign`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lawyerId: user?.id }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j?.error ?? `HTTP ${res.status}`);
      }
      showToast({
        variant: "success",
        title: t("تم تعيين الاستشارة لك", "Consultation assigned to you"),
      });
      load();
    } catch (e: unknown) {
      showToast({
        variant: "danger",
        title: t("فشل التعيين", "Assignment failed"),
        description: e instanceof Error ? e.message : "Unknown error",
      });
    } finally {
      setSubmitting(null);
    }
  };

  // Submit the attorney's reply — completes the consultation
  const handleSubmit = async () => {
    if (!consultation || notes.trim().length < 10) return;
    setSubmitting("complete");
    try {
      const res = await fetch(`/api/admin/consultations/${consultation.id}/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attorneyNotes: notes.trim() }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j?.error ?? `HTTP ${res.status}`);
      }
      showToast({
        variant: "success",
        title: t("تم إرسال الرد", "Reply submitted"),
      });
      router.push("/dashboard/lawyer");
    } catch (e: unknown) {
      showToast({
        variant: "danger",
        title: t("فشل الإرسال", "Submission failed"),
        description: e instanceof Error ? e.message : "Unknown error",
      });
    } finally {
      setSubmitting(null);
    }
  };

  if (!user) {
    return (
      <div className="container-page max-w-3xl py-16">
        <Alert variant="info">{t("يلزم تسجيل الدخول.", "Sign-in required.")}</Alert>
        <div className="mt-4">
          <Link href={`/auth/login?redirect=/dashboard/lawyer/consultation/${id}`}>
            <Button>{t("تسجيل الدخول", "Sign in")}</Button>
          </Link>
        </div>
      </div>
    );
  }

  if (!isAuthorized) {
    return (
      <div className="container-page max-w-3xl py-16">
        <Alert variant="danger">{t("غير مصرّح.", "Unauthorized.")}</Alert>
      </div>
    );
  }

  if (loading || !consultation) {
    return (
      <div className="container-page max-w-3xl py-16 text-center text-ink-500">
        <Loader2 className="mx-auto h-6 w-6 animate-spin" />
        <p className="mt-2 text-sm">{t("جاري التحميل...", "Loading...")}</p>
        {error && (
          <Alert variant="danger" className="mt-4 text-start">
            {error}
          </Alert>
        )}
      </div>
    );
  }

  const isCompleted = consultation.status === "COMPLETED";
  const canReply = consultation.status === "ASSIGNED";

  return (
    <div className="container-page max-w-4xl py-10">
      <Link
        href="/dashboard/lawyer"
        className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:text-brand-800"
      >
        <ArrowRight className="h-4 w-4 rtl:rotate-180" />
        {t("العودة لقائمة الانتظار", "Back to queue")}
      </Link>

      <div className="mb-6 flex flex-wrap items-center gap-2">
        <Badge tone="info" icon={<MessageSquareQuote className="h-3.5 w-3.5" />}>
          {t("استشارة", "Consultation")} #{consultation.roundNumber}
        </Badge>
        <Badge tone={STATUS_TONE[consultation.status] ?? "info"}>
          {consultation.status}
        </Badge>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* User's question */}
          {consultation.question && (
            <Card>
              <CardHeader title={t("سؤال العميل", "Client question")} />
              <CardBody>
                <p className="rounded-lg bg-ink-50 p-4 text-sm leading-7 text-ink-800">
                  {consultation.question}
                </p>
              </CardBody>
            </Card>
          )}

          {/* Analysis context */}
          {analysis && (
            <Card>
              <CardHeader
                icon={<FileText className="h-5 w-5" />}
                title={t("سياق التحليل", "Analysis context")}
              />
              <CardBody className="space-y-3">
                <h3 className="text-sm font-bold text-ink-900">{analysis.documentTitle}</h3>
                {analysis.summary && (
                  <p className="text-sm leading-7 text-ink-700">{analysis.summary}</p>
                )}
                {analysis.risks && analysis.risks.length > 0 && (
                  <div>
                    <h4 className="text-xs font-semibold text-ink-600">
                      {t("المخاطر", "Risks")}
                    </h4>
                    <ul className="mt-1 list-disc space-y-1 ps-5 text-sm text-ink-700">
                      {analysis.risks.map((r, i) => (
                        <li key={i}>{r.text}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="pt-2">
                  <Link
                    href={`/analyses/${analysis.id}`}
                    className="text-sm font-semibold text-brand-700 hover:underline"
                  >
                    {t("عرض التحليل الكامل ←", "View full analysis →")}
                  </Link>
                </div>
              </CardBody>
            </Card>
          )}

          {/* Attorney notes — already submitted */}
          {isCompleted && consultation.attorneyNotes && (
            <Card>
              <CardHeader
                icon={<CheckCircle2 className="h-5 w-5 text-emerald-600" />}
                title={t("ملاحظاتك المرسلة", "Your submitted notes")}
              />
              <CardBody>
                <div className="whitespace-pre-wrap rounded-xl bg-emerald-50 p-5 text-sm leading-7 text-ink-800">
                  {consultation.attorneyNotes}
                </div>
              </CardBody>
            </Card>
          )}

          {/* Reply form — only when assigned to this lawyer */}
          {canReply && (
            <Card>
              <CardHeader
                icon={<Gavel className="h-5 w-5" />}
                title={t("إرسال الرد", "Submit reply")}
              />
              <CardBody className="space-y-4">
                <label
                  htmlFor="notes"
                  className="block text-sm font-semibold text-ink-800"
                >
                  {t("ملاحظات المحامي (10 أحرف على الأقل)", "Attorney notes (min 10 characters)")}
                </label>
                <Textarea
                  id="notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={6}
                  placeholder={
                    locale === "ar"
                      ? "اكتب ردك القانوني للعميل بناءً على التحليل والسؤال المطروح..."
                      : "Write your legal response to the client based on the analysis and question..."
                  }
                />
                <div className="flex items-center justify-between">
                  <span className="text-xs text-ink-500">
                    {notes.trim().length} / 10 {t("حرف كحد أدنى", "min chars")}
                  </span>
                  <Button
                    onClick={handleSubmit}
                    disabled={notes.trim().length < 10 || submitting !== null}
                    loading={submitting === "complete"}
                    icon={
                      submitting === "complete" ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4" />
                      )
                    }
                  >
                    {t("إرسال وإكمال", "Submit & complete")}
                  </Button>
                </div>
              </CardBody>
            </Card>
          )}

          {/* Not yet assigned — lawyer can self-assign */}
          {(consultation.status === "REQUESTED" || consultation.status === "PAID") && (
            <Card>
              <CardBody>
                <Alert variant="info" title={t("الاستشارة غير معيّنة", "Consultation not assigned")}>
                  {t(
                    "يجب تعيين هذه الاستشارة لمحامٍ قبل التمكن من إرسال الرد. اضغط الزر أدناه لتعيينها لك.",
                    "This consultation must be assigned to a lawyer before you can reply. Click below to assign it to yourself.",
                  )}
                </Alert>
                <div className="mt-4">
                  <Button
                    onClick={handleAssign}
                    disabled={submitting !== null}
                    loading={submitting === "assign"}
                    icon={
                      submitting === "assign" ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Gavel className="h-4 w-4" />
                      )
                    }
                  >
                    {t("تعيين لي", "Assign to me")}
                  </Button>
                </div>
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
