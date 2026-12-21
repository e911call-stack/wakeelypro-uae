import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";

/**
 * Subscription terms shown on the pricing page. Items not built yet are
 * labelled "under construction" so nobody is told a feature works when it
 * does not. Subject to review by UAE counsel before relying on it.
 */
const TERMS = {
  ar: [
    { h: "الخطط المشمولة", b: "الاشتراك الشهري للتحليلات (29.99 درهم)، واشتراكات المحامين الشهرية (Basic بـ 149 درهم، Pro بـ 299 درهم). تُدفع كل مدة مقدماً عن شهر تقويمي واحد من تاريخ التفعيل." },
    { h: "لا توجد فترة تجربة مجانية", b: "لا تُقدَّم أي فترة تجربة مجانية على أي خطة مدفوعة. يبدأ الاشتراك ويُحتسب من تاريخ الدفع المؤكد." },
    { h: "الدفع والتفعيل", b: "يتم الدفع عبر بوابة إلكترونية محلية بالدرهم الإماراتي أو بتحويل بنكي إماراتي، ويُفعَّل الاشتراك عند تأكيد الدفع (آلياً في مدفوعات البوابة، ويدوياً خلال 24 ساعة للتحويلات). (قيد الإنشاء: الدفع المتكرر التلقائي.)" },
    { h: "التجديد", b: "لا يتجدد الاشتراك تلقائياً حالياً؛ تحتاج إلى دفع الشهر التالي لمواصلة الاشتراك. (قيد الإنشاء: التجديد التلقائي.)" },
    { h: "الإلغاء", b: "يمكنك إيقاف الاشتراك في أي وقت عبر support@wakeelypro.ae. يسري الإلغاء بعد نهاية الشهر المدفوع، ولا تُحتسب رسوم بعده. (قيد الإنشاء: الإلغاء من الحساب مباشرة.)" },
    { h: "لا استرداد", b: "جميع المدفوعات غير قابلة للاسترداد، بما في ذلك الشهر الذي تم إلغاؤه قبل انتهائه. لا تُسترد رسوم الاشتراك لأي سبب." },
    { h: "حدود الخدمة", b: "اشتراكات المحامين برامج لإدارة المكتب فقط. لا تمنح أي أفضلية في الدليل ولا تؤثر على ترتيب الظهور، ولا تُعد بديلاً عن اتفاق الأتعاب الكتابي بين المحامي والعميل؛ لا يوجد حد أدنى منشور ملزم للأتعاب في الإمارات." },
    { h: "تغيير الأسعار", b: "قد نغيّر الأسعار للاشتراكات الجديدة. لا يسري أي تغيير على اشتراك قائم قبل نهاية مدته المدفوعة." },
  ],
  en: [
    { h: "Plans covered", b: "Monthly analyses subscription (29.99 AED) and monthly lawyer subscriptions (Basic 149 AED, Pro 299 AED). Each period is paid in advance for one calendar month from the activation date." },
    { h: "No free trial", b: "No free trial period is offered on any paid plan. A subscription starts and is counted from the date the payment is confirmed." },
    { h: "Payment and activation", b: "Payment is via a local UAE online gateway in AED or by UAE bank transfer, and the subscription activates on confirmation (automatically for gateway payments, manually within 24 hours for transfers). (Under construction: automatic recurring payment.)" },
    { h: "Renewal", b: "Subscriptions do not renew automatically at the moment; you must pay for the next month to continue. (Under construction: automatic renewal.)" },
    { h: "Cancellation", b: "You can stop a subscription at any time by emailing support@wakeelypro.ae. Cancellation takes effect at the end of the paid month and no charges apply after that. (Under construction: cancelling from your account.)" },
    { h: "No refunds", b: "All payments are non-refundable, including the remainder of a month you cancel before it ends. Subscription fees are not refunded for any reason." },
    { h: "Scope of lawyer subscriptions", b: "Lawyer subscriptions are practice-management software only. They do not give any advantage in the directory or affect listing order, and they do not replace the written fee agreement between attorney and client (there is no published binding minimum fee in the UAE)." },
    { h: "Price changes", b: "We may change prices for new subscriptions. No change applies to an existing subscription before its paid period ends." },
  ],
};

export function SubscriptionTerms({ locale }: { locale: string }) {
  const ar = locale === "ar";
  const items = ar ? TERMS.ar : TERMS.en;
  return (
    <section className="mt-16" aria-labelledby="subscription-terms-heading">
      <Card>
        <CardHeader
          title={ar ? "شروط الاشتراك" : "Subscription terms"}
          description={ar ? "تنطبق هذه الشروط على جميع الاشتراكات المدفوعة." : "These terms apply to all paid subscriptions."}
        />
        <CardBody>
          <dl className="space-y-4">
            {items.map((i) => (
              <div key={i.h}>
                <dt className="text-sm font-bold text-ink-900">{i.h}</dt>
                <dd className="mt-1 text-sm leading-relaxed text-ink-700">{i.b}</dd>
              </div>
            ))}
          </dl>
          <Alert variant="info" className="mt-6">
            <p className="text-xs">
              {ar
                ? "هذه الشروط قيد المراجعة القانونية ولا تُعد نصيحة قانونية."
                : "These terms are subject to legal review and are not legal advice."}
            </p>
          </Alert>
        </CardBody>
      </Card>
    </section>
  );
}
