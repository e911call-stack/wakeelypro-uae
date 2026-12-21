"use client";

import { useCallback } from "react";
import { showToast } from "@/components/ui/toast";

interface ToastOptions {
  title: string;
  description?: string;
  variant?: "default" | "destructive";
}

export function useToast() {
  const toast = useCallback((opts: ToastOptions) => {
    const variant = opts.variant === "destructive" ? "danger" as const : "success" as const;
    showToast({
      variant,
      title: opts.title,
      description: opts.description,
    });
  }, []);

  return { toast };
}
