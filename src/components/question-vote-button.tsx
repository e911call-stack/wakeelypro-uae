"use client";

import { useState } from "react";
import { ThumbsUp } from "lucide-react";

export function QuestionVoteButton({
  questionId,
  helpfulCount,
}: {
  questionId: string;
  helpfulCount: number;
}) {
  const [count, setCount] = useState(helpfulCount);
  const [voted, setVoted] = useState(false);
  const [loading, setLoading] = useState(false);

  async function vote() {
    if (voted) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/legal/questions/${questionId}/vote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ value: 1 }),
      });
      if (res.ok) {
        const data = await res.json();
        setCount(data.helpfulCount ?? count + 1);
        setVoted(true);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      type="button"
      onClick={vote}
      disabled={loading || voted}
      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold transition-colors ${
        voted
          ? "border-brand-200 bg-brand-50 text-brand-700"
          : "border-ink-200 bg-white text-ink-700 hover:bg-ink-50"
      }`}
    >
      <ThumbsUp className="h-3 w-3" />
      {count} مفيد
    </button>
  );
}
