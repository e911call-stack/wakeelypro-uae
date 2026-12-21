"use client";

import {useState, useRef, useEffect} from "react";
import {useRouter} from "next/navigation";
import Link from "next/link";
import {useSession} from "@/lib/session-provider";
import {useLocale} from "@/lib/locale-provider";
import {Button} from "@/components/ui/button";
import {Card, CardBody, CardHeader} from "@/components/ui/card";
import {Textarea} from "@/components/ui/input";
import {Badge} from "@/components/ui/badge";
import {Alert} from "@/components/ui/alert";
import {showToast} from "@/components/ui/toast";
import {Sparkles, Send, ArrowRight, CheckCircle2, Scale, FileText, Clock, Loader2, Gavel} from "lucide-react";
import {AiUsageNotice} from "@/components/ai-usage-notice";

type Msg = { role: "user" | "assistant"; content: string; ts: number };
type Step = "describe" | "conversation" | "analyzing" | "done";

type FinalResult = {
  intakeId: string;
  explanation: string;
  sources: Array<{ lawName: string; articleNumber?: string; excerpt?: string }>;
  nextSteps: string[];
  recommendedDocuments: string[];
  needsLawyer: boolean;
  confidence: number;
  recommendedLawyers: Array<{
    lawyerId: string;
    name: string;
    matchScore: number;
    matchReasons: string[];
    verified: boolean;
    rating: number;
    cities: string[];
    specialties: string[];
  }>;
  recommendedServices: Array<{
    id: string;
    slug: string;
    nameAr: string;
    nameEn: string;
    priceAed: number;
    estimatedHours: number | null;
    category: string;
    deliveryMode: string;
    score: number;
  }>;
};

export default function IntakePage() {
  const { user } = useSession();
  const { locale } = useLocale();
  const router = useRouter();
  const [text, setText] = useState("");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [step, setStep] = useState<Step>("describe");
  const [intakeId, setIntakeId] = useState<string | null>(null);
  const [pendingQuestion, setPendingQuestion] = useState<string | null>(null);
  const [answer, setAnswer] = useState("");
  const [final, setFinal] = useState<FinalResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [visibility, setVisibility] = useState<"ai_only" | "public_q" | "private_q">("ai_only");
  const [createQuestion, setCreateQuestion] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, step]);

  const ar = locale === "ar";

  async function startIntake() {
    if (!user) {
      router.push("/auth/login?redirect=/intake");
      return;
    }
    if (text.trim().length < 10) {
      showToast({ variant: "warning", title: ar ? "النص قصير جداً" : "Text too short", description: ar ? "اكتب 10 أحرف على الأقل" : "Please write at least 10 characters" });
      return;
    }
    setStep("conversation");
    setError(null);
    setMessages([{ role: "user", content: text, ts: Date.now() }]);

    try {
      const res = await fetch("/api/legal/intake", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, language: locale }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "unknown_error");
        setStep("describe");
        return;
      }
      setIntakeId(data.intakeId);
      if (data.followUp) {
        setMessages((m) => [...m, { role: "assistant", content: data.followUp.question, ts: Date.now() }]);
        setPendingQuestion(data.followUp.question);
      } else {
        await finalize(data.intakeId);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "network_error");
      setStep("describe");
    }
  }

  async function sendAnswer() {
    if (!intakeId || answer.trim().length < 1) return;
    setMessages((m) => [...m, { role: "user", content: answer, ts: Date.now() }]);
    const localAnswer = answer;
    setAnswer("");
    setError(null);

    try {
      const res = await fetch(`/api/legal/intake/${intakeId}/answer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answer: localAnswer }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "unknown_error");
        return;
      }
      if (data.followUp) {
        setMessages((m) => [...m, { role: "assistant", content: data.followUp.question, ts: Date.now() }]);
        setPendingQuestion(data.followUp.question);
      } else {
        setPendingQuestion(null);
        await finalize(intakeId);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "network_error");
    }
  }

  async function finalize(id: string) {
    setStep("analyzing");
    try {
      const res = await fetch(`/api/legal/intake/${id}/finalize`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visibility, createQuestion }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "analysis_failed");
        setStep("conversation");
        return;
      }
      setFinal({
        intakeId: id,
        explanation: data.analysis.explanation,
        sources: data.analysis.sources,
        nextSteps: data.analysis.nextSteps,
        recommendedDocuments: data.analysis.recommendedDocuments,
        needsLawyer: data.analysis.needsLawyer,
        confidence: data.analysis.confidence,
        recommendedLawyers: data.recommendedLawyers || [],
        recommendedServices: data.recommendedServices || [],
      });
      setStep("done");
    } catch (e) {
      setError(e instanceof Error ? e.message : "network_error");
      setStep("conversation");
    }
  }

  if (!user) {
    return (
      <div className="container-page py-16">
        <Card>
          <CardBody>
            <h1 className="text-2xl font-bold text-ink-900">
              {ar ? "تحتاج إلى تسجيل الدخول لبدء الاستشارة الذكية" : "Please sign in to start AI legal intake"}
            </h1>
            <p className="mt-2 text-ink-600">
              {ar
                ? "الاستشارة القانونية الذكية تتطلب حساباً لحفظ تحليلك القانوني ومطابقتك مع المحامين المناسبين."
                : "AI legal intake requires an account so we can save your analysis and match you with lawyers."}
            </p>
            <Button className="mt-4" onClick={() => router.push("/auth/login?redirect=/intake")}>
              {ar ? "تسجيل الدخول" : "Sign in"}
            </Button>
          </CardBody>
        </Card>
      </div>
    );
  }

  return (
    <div className="container-page py-8 lg:py-12">
      <div className="mx-auto max-w-3xl">
        <div className="mb-6 flex items-center gap-3">
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-brand-600 to-accent-500 text-white shadow-md">
            <Sparkles className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-ink-900 sm:text-3xl">
              {ar ? "استشارة قانونية ذكية" : "AI Legal Intake"}
            </h1>
            <p className="text-sm text-ink-600">
              {ar
                ? "صف مشكلتك القانونية بلغتك الطبيعية وسنحللها ونوجهك للخطوة التالية"
                : "Describe your legal problem in your own words — we'll analyze it and guide your next steps"}
            </p>
          </div>
        </div>

        {step === "describe" && (
          <Card>
            <CardHeader
              title={ar ? "ما المشكلة القانونية التي يمكن أن نساعدك في فهمها؟" : "What legal problem can we help you understand?"}
              description={ar ? "اكتب وصفاً حراً لمشكلتك — كلما زادت التفاصيل، كان التحليل أدق." : "Write a free-form description — the more detail, the more accurate the analysis."}
            />
            <CardBody>
              <Textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={ar ? "مثال: مالك الشقة في دبي أخبرني أن عليّ الإخلاء خلال 3 أيام لأنني اشتكيت من حالة المبنى. ما هي حقوقي؟" : "Example: My landlord in Dubai told me I have 3 days to leave because I complained about the building condition. What are my rights?"}
                rows={6}
                className="text-base"
              />
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <Button onClick={startIntake} icon={<Sparkles className="h-4 w-4" />}>
                  {ar ? "حلّل وضعي" : "Analyze My Situation"}
                </Button>
                <span className="text-xs text-ink-500">
                  {text.length} / 8000 {ar ? "حرف" : "chars"}
                </span>
              </div>
              <Alert variant="info" className="mt-4" title={ar ? "خصوصية معلوماتك" : "Your privacy"}>
                {ar
                  ? "نظامنا يكشف تلقائياً المعلومات الشخصية الحساسة (أرقام الهواتف، البريد الإلكتروني، أرقام الهوية) ويحذفها قبل نشر أي سؤال علناً. يمكنك اختيار البقاء خاصاً تماماً."
                  : "Our system automatically detects and redacts sensitive personal information (phone numbers, emails, ID numbers) before any question is published publicly. You can also choose to keep everything private."}
              </Alert>
              {error && (
                <Alert variant="danger" className="mt-4" title={ar ? "حدث خطأ" : "Error"}>
                  {error}
                </Alert>
              )}
            </CardBody>
          </Card>
        )}

        {(step === "conversation" || step === "analyzing") && (
          <Card>
            <CardBody>
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-semibold text-ink-900">
                  {ar ? "المحادثة" : "Conversation"}
                </h2>
                {step === "analyzing" && (
                  <Badge variant="info" icon={<Loader2 className="h-3 w-3 animate-spin" />}>
                    {ar ? "جاري التحليل..." : "Analyzing..."}
                  </Badge>
                )}
              </div>
              <div className="max-h-96 overflow-y-auto rounded-xl bg-ink-50 p-4">
                <div className="space-y-3">
                  {messages.map((m, i) => (
                    <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                      <div className={`max-w-[80%] rounded-2xl px-4 py-2 text-sm ${m.role === "user" ? "bg-brand-600 text-white" : "bg-white text-ink-900 ring-1 ring-ink-200"}`}>
                        <div className="mb-1 flex items-center gap-1.5 text-[10px] opacity-70">
                          {m.role === "user" ? (
                            <span>{user.name}</span>
                          ) : (
                            <>
                              <Sparkles className="h-3 w-3" />
                              <span>{ar ? "المساعد القانوني" : "Legal Assistant"}</span>
                            </>
                          )}
                        </div>
                        <p className="whitespace-pre-wrap leading-relaxed">{m.content}</p>
                      </div>
                    </div>
                  ))}
                  {step === "analyzing" && (
                    <div className="flex items-center gap-2 px-2 text-sm text-ink-500">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>{ar ? "أحلل المشكلة، أبحث في المصادر القانونية، أوافق المحامين المناسبين..." : "Analyzing problem, retrieving legal sources, matching lawyers..."}</span>
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>
              </div>
              {step === "conversation" && pendingQuestion && (
                <div className="mt-4">
                  <Textarea
                    value={answer}
                    onChange={(e) => setAnswer(e.target.value)}
                    placeholder={ar ? "اكتب إجابتك هنا..." : "Type your answer here..."}
                    rows={3}
                  />
                  <div className="mt-3 flex items-center justify-between">
                    <Button variant="ghost" onClick={() => finalize(intakeId!)}>
                      {ar ? "تخطّي ومتابعة التحليل" : "Skip & finalize"}
                    </Button>
                    <Button onClick={sendAnswer} icon={<Send className="h-4 w-4" />} disabled={!answer.trim()}>
                      {ar ? "إرسال" : "Send"}
                    </Button>
                  </div>
                </div>
              )}
              {error && (
                <Alert variant="danger" className="mt-4" title={ar ? "خطأ" : "Error"}>
                  {error}
                </Alert>
              )}
            </CardBody>
          </Card>
        )}

        {step === "done" && final && (
          <FinalResultView
            final={final}
            ar={ar}
            visibility={visibility}
            setVisibility={setVisibility}
            createQuestion={createQuestion}
            setCreateQuestion={setCreateQuestion}
            onCreateQuestion={async () => {
              setCreateQuestion(true);
              await finalize(final.intakeId);
            }}
            onRestart={() => {
              setStep("describe");
              setText("");
              setMessages([]);
              setIntakeId(null);
              setFinal(null);
              setPendingQuestion(null);
              setCreateQuestion(false);
            }}
          />
        )}
      </div>
    </div>
  );
}

function FinalResultView({
  final,
  ar,
  visibility,
  setVisibility,
  createQuestion,
  onCreateQuestion,
  onRestart,
}: {
  final: FinalResult;
  ar: boolean;
  visibility: "ai_only" | "public_q" | "private_q";
  setVisibility: (v: "ai_only" | "public_q" | "private_q") => void;
  createQuestion: boolean;
  setCreateQuestion: (v: boolean) => void;
  onCreateQuestion: () => void;
  onRestart: () => void;
}) {

  return (
    <div className="space-y-5">
      <Card>
        <CardBody>
          <div className="mb-4 flex items-center gap-2">
            <CheckCircle2 className="h-6 w-6 text-emerald-500" />
            <h2 className="text-xl font-bold text-ink-900">
              {ar ? "نتيجة التحليل القانوني" : "Legal Analysis Result"}
            </h2>
          </div>
          <div className="mb-4 flex items-center gap-3">
            {final.needsLawyer && (
              <Badge variant="neutral" icon={<Gavel className="h-3 w-3" />}>
                {ar ? "مؤشر معلوماتي: قد تحتاج إلى محامٍ" : "Informational indicator: a lawyer may be needed"}
              </Badge>
            )}
          </div>
          <div className="prose prose-sm max-w-none whitespace-pre-wrap text-ink-800">
            {final.explanation}
          </div>
        </CardBody>
      </Card>

      {final.sources.length > 0 && (
        <Card>
          <CardHeader
            title={ar ? "المصادر القانونية المعتمدة" : "Verified Legal Sources"}
            description={ar ? "هذه مصادر حقيقية من قاعدة بيانات القانون الإماراتي." : "These are real sources from the UAE law corpus."}
          />
          <CardBody>
            <ul className="space-y-2">
              {final.sources.map((s, i) => (
                <li key={i} className="rounded-lg bg-ink-50 p-3">
                  <div className="flex items-center gap-2">
                    <Scale className="h-4 w-4 text-brand-600" />
                    <span className="font-semibold text-ink-900">
                      {s.lawName}
                      {s.articleNumber && <span className="text-ink-600"> — {s.articleNumber}</span>}
                    </span>
                  </div>
                  {s.excerpt && <p className="mt-1 text-sm text-ink-600">{s.excerpt}</p>}
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      )}

      {final.nextSteps.length > 0 && (
        <Card>
          <CardHeader title={ar ? "الخطوات التالية" : "Next Steps"} />
          <CardBody>
            <ol className="space-y-2">
              {final.nextSteps.map((step, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="grid h-6 w-6 flex-shrink-0 place-items-center rounded-full bg-brand-100 text-xs font-bold text-brand-700">
                    {i + 1}
                  </span>
                  <span className="text-sm text-ink-700">{step}</span>
                </li>
              ))}
            </ol>
          </CardBody>
        </Card>
      )}

      {final.recommendedDocuments.length > 0 && (
        <Card>
          <CardHeader title={ar ? "مستندات قد تساعد" : "Documents That May Help"} icon={<FileText className="h-4 w-4" />} />
          <CardBody>
            <div className="flex flex-wrap gap-2">
              {final.recommendedDocuments.map((d, i) => (
                <Badge key={i} variant="neutral">
                  {d}
                </Badge>
              ))}
            </div>
          </CardBody>
        </Card>
      )}

      {final.recommendedServices.length > 0 && (
        <Card className="border-r-4 border-r-brand-500">
          <CardHeader
            title={ar ? "خدمات قانونية موصى بها" : "Recommended Legal Services"}
            description={ar ? "ابدأ إجراءً قانونياً محدداً بناءً على وضعك" : "Start a specific legal procedure based on your situation"}
            icon={<Sparkles className="h-4 w-4 text-brand-600" />}
          />
          <CardBody>
            <div className="space-y-3">
              {final.recommendedServices.map((s) => (
                <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ink-200 p-3">
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-ink-900">{ar ? s.nameAr : s.nameEn}</span>
                      <Badge tone="success">{ar ? "عن بُعد" : "Remote"}</Badge>
                    </div>
                    <div className="mt-1 text-xs text-ink-500">
                      {s.estimatedHours && (
                        <span><Clock className="inline h-3 w-3" /> {ar ? `~${Math.round(s.estimatedHours / 24)} يوم` : `~${Math.round(s.estimatedHours / 24)} days`}</span>
                      )}
                    </div>
                  </div>
                  <div className="text-end">
                    <div className="text-lg font-bold text-brand-700">{s.priceAed} AED</div>
                    <Link href={`/services/${s.slug}`}>
                      <Button size="sm" variant="outline" className="mt-1">
                        {ar ? "عرض التفاصيل" : "View details"}
                      </Button>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </CardBody>
        </Card>
      )}

      <Card>
        <CardHeader
          title={ar ? "دليل المحامين المرخصين" : "Directory of licensed lawyers"}
          description={ar
            ? "الدليل مجاني ويعرض المحامين دون ترتيب أو تقييم أو توصية. لا تُوصي المنصة بأي محامٍ، والاختيار والتواصل مسؤولية المستخدم."
            : "The directory is free and lists lawyers without ranking, rating or recommendation. WakeelyPro does not recommend any lawyer. You choose whom to contact."}
        />
        <CardBody>
          <Link href="/lawyers">
            <Button size="sm" variant="outline" icon={<ArrowRight className="h-3 w-3" />}>
              {ar ? "تصفّح دليل المحامين المرخصين" : "Browse the directory of licensed lawyers"}
            </Button>
          </Link>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={ar ? "ماذا بعد؟" : "What's next?"} />
        <CardBody>
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-sm font-semibold text-ink-700">
                {ar ? "كيف تريد المتابعة؟" : "How would you like to proceed?"}
              </label>
              <div className="grid gap-2 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => setVisibility("ai_only")}
                  className={`rounded-lg border p-3 text-sm text-right ${visibility === "ai_only" ? "border-brand-500 bg-brand-50" : "border-ink-200"}`}
                >
                  <div className="font-semibold text-ink-900">{ar ? "تحليل ذكي فقط" : "AI info only"}</div>
                  <div className="text-xs text-ink-500">{ar ? "ابقِ كل شيء خاصاً" : "Keep everything private"}</div>
                </button>
                <button
                  type="button"
                  onClick={() => setVisibility("private_q")}
                  className={`rounded-lg border p-3 text-sm text-right ${visibility === "private_q" ? "border-brand-500 bg-brand-50" : "border-ink-200"}`}
                >
                  <div className="font-semibold text-ink-900">{ar ? "مسألة خاصة" : "Private matter"}</div>
                  <div className="text-xs text-ink-500">{ar ? "إنشاء قضية خاصة بك" : "Create a private legal matter"}</div>
                </button>
                <button
                  type="button"
                  onClick={() => setVisibility("public_q")}
                  className={`rounded-lg border p-3 text-sm text-right ${visibility === "public_q" ? "border-brand-500 bg-brand-50" : "border-ink-200"}`}
                >
                  <div className="font-semibold text-ink-900">{ar ? "سؤال علني" : "Public question"}</div>
                  <div className="text-xs text-ink-500">{ar ? "احصل على إجابات من المحامين" : "Get answers from lawyers"}</div>
                </button>
              </div>
            </div>
            {!createQuestion && visibility !== "ai_only" && (
              <Button onClick={onCreateQuestion} icon={<CheckCircle2 className="h-4 w-4" />}>
                {ar ? "إنشاء وحفظ" : "Create & save"}
              </Button>
            )}
            <AiUsageNotice />
            <div className="flex gap-2">
              <Button variant="outline" onClick={onRestart}>
                {ar ? "بدء استشارة جديدة" : "Start a new intake"}
              </Button>
            </div>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
