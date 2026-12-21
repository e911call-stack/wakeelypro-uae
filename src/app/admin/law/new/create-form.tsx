"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/input";
import { showToast } from "@/components/ui/toast";
import { Loader2, Save } from "lucide-react";
import { LAW_TYPES } from "@/lib/admin/legal-corpus-shared";

interface CorpusCreateFormProps {
  isAr: boolean;
}

export function CorpusCreateForm({ isAr }: CorpusCreateFormProps) {
  const [lawName, setLawName] = useState("");
  const [lawNameEn, setLawNameEn] = useState("");
  const [lawType, setLawType] = useState<string>(LAW_TYPES[0]);
  const [articleNumber, setArticleNumber] = useState("");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleCreate = async () => {
    if (!lawName.trim()) {
      showToast({ variant: "warning", title: isAr ? "اسم القانون مطلوب" : "Law name is required" });
      return;
    }
    if (!content.trim()) {
      showToast({ variant: "warning", title: isAr ? "المحتوى مطلوب" : "Content is required" });
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/admin/law", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lawName: lawName.trim(),
          lawNameEn: lawNameEn.trim() || null,
          lawType,
          articleNumber: articleNumber.trim() || null,
          title: title.trim() || null,
          content: content.trim(),
          sourceUrl: sourceUrl.trim() || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast({ variant: "danger", title: data.error ?? (isAr ? "فشل الإنشاء" : "Creation failed") });
        return;
      }
      showToast({ variant: "success", title: isAr ? "تم الإنشاء" : "Created", description: data.message });
      // Redirect to the new article's detail page
      if (data.id) {
        router.push(`/admin/law/${data.id}`);
      } else {
        router.push("/admin/law");
      }
      router.refresh();
    } catch {
      showToast({ variant: "danger", title: isAr ? "خطأ في الشبكة" : "Network error" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={isAr ? "اسم القانون (عربي)" : "Law Name (Arabic)"} required>
          <Input value={lawName} onChange={(e) => setLawName(e.target.value)} />
        </Field>
        <Field label={isAr ? "اسم القانون (إنجليزي)" : "Law Name (English)"}>
          <Input value={lawNameEn} onChange={(e) => setLawNameEn(e.target.value)} dir="ltr" />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={isAr ? "النوع" : "Type"}>
          <select
            value={lawType}
            onChange={(e) => setLawType(e.target.value)}
            className="w-full rounded-md border border-ink-200 bg-white px-3 py-2 text-sm text-ink-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          >
            {LAW_TYPES.map((tp) => <option key={tp} value={tp}>{tp}</option>)}
          </select>
        </Field>
        <Field label={isAr ? "رقم المادة" : "Article Number"}>
          <Input value={articleNumber} onChange={(e) => setArticleNumber(e.target.value)} />
        </Field>
      </div>

      <Field label={isAr ? "العنوان" : "Title"}>
        <Input value={title} onChange={(e) => setTitle(e.target.value)} />
      </Field>

      <Field label={isAr ? "المحتوى" : "Content"} required>
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={10}
          className="w-full rounded-md border border-ink-200 bg-white px-3 py-2 text-sm text-ink-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
        />
      </Field>

      <Field label={isAr ? "رابط المصدر" : "Source URL"}>
        <Input value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} dir="ltr" />
      </Field>

      <div className="flex justify-end">
        <Button onClick={handleCreate} disabled={loading} icon={loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}>
          {isAr ? "إنشاء المقال" : "Create Article"}
        </Button>
      </div>
    </div>
  );
}
