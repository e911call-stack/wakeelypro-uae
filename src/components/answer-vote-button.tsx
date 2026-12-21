"use client";

import { useState } from "react";
import { ThumbsUp } from "lucide-react";

export function AnswerVoteButton({
  answerId,
  helpfulVotes,
}: {
  answerId: string;
  helpfulVotes: number;
}) {
  const [count, setCount] = useState(helpfulVotes);
  const [voted, setVoted] = useState(false);
  const [loading, setLoading] = useState(false);

  async function vote() {
    if (voted) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/legal/answers/${answerId}/vote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ helpful: true }),
      });
      if (res.ok) {
        const data = await res.json();
        setCount(data.helpfulVotes ?? count + 1);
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
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium transition-colors ${
        voted
          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
          : "border-ink-200 bg-white text-ink-600 hover:bg-ink-50"
      }`}
    >
      <ThumbsUp className="h-3 w-3" />
      مفيد ({count})
    </button>
  );
}
