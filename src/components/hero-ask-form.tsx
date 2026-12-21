"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Hero question box (landing redesign): type your problem, land on the
 *  ask form with the title prefilled. Empty submit still routes there. */
export function HeroAskForm({ locale }: { locale: "ar" | "en" }) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const isAr = locale === "ar";

  return (
    <form
      className="flex flex-col gap-2 sm:flex-row sm:items-center"
      onSubmit={(e) => {
        e.preventDefault();
        const q = value.trim();
        router.push(q ? `/questions/ask?q=${encodeURIComponent(q)}` : "/questions/ask");
      }}
    >
      <Input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={isAr ? "ما مشكلتك القانونية؟ مثال: المالك يريد إخلائي دون إنذار" : "What's your legal problem? e.g. My landlord wants to evict me without notice"}
        className="h-12 flex-1 rounded-xl bg-white text-sm shadow-sm"
        aria-label={isAr ? "اكتب سؤالك القانوني" : "Type your legal question"}
      />
      <Button type="submit" size="lg" className="h-12 shrink-0" icon={<MessageSquare className="h-4 w-4" />}>
        {isAr ? "اسأل محامياً الآن" : "Ask a lawyer now"}
      </Button>
    </form>
  );
}
