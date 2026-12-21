"use client";

import {useState, useTransition} from "react";
import {useRouter} from "next/navigation";
import {Button} from "@/components/ui/button";
import {showToast} from "@/components/ui/toast";
import {useLocale} from "@/lib/locale-provider";
import {Loader2} from "lucide-react";

interface AdminActionButtonProps {
  href: string;
  method?: "POST" | "PATCH" | "DELETE";
  body?: Record<string, unknown>;
  label: string;
  variant?: "default" | "outline" | "ghost" | "destructive";
  size?: "sm" | "default" | "lg";
  /** Pre-rendered icon element (e.g. <ShieldAlert className="h-4 w-4" />).
   * NOT a component reference — must be a ReactNode so it can be passed from
   * a Server Component to this Client Component. */
  icon?: React.ReactNode;
  /** If true, asks for a reason (e.g. suspension). Shows a prompt() dialog. */
  requireReason?: boolean;
  reasonLabel?: string;
  /** If true, shows a typed confirmation dialog (for dangerous actions). */
  requireTypedConfirm?: boolean;
  confirmText?: string;
  /** Whether to refresh the page after success. Default: true. */
  refreshAfter?: boolean;
  /** Optional redirect after success */
  redirectTo?: string;
  /** Disable the button */
  disabled?: boolean;
}

/**
 * Reusable admin mutation button. Calls an API route, shows a toast,
 * and refreshes the page (or redirects) on success.
 *
 * Every mutation goes through /api/admin/* which uses requireAdmin() —
 * server-side authorization, fresh role check.
 */
export function AdminActionButton({
  href,
  method = "POST",
  body,
  label,
  variant = "default",
  size = "sm",
  icon,
  requireReason = false,
  reasonLabel,
  requireTypedConfirm = false,
  confirmText,
  refreshAfter = true,
  redirectTo,
  disabled,
}: AdminActionButtonProps) {
  const [isPending, _startTransition] = useTransition();
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const { locale } = useLocale();
  const isAr = locale === "ar";

  const handleClick = async () => {
    // 1. Typed confirmation (for destructive actions)
    if (requireTypedConfirm && confirmText) {
      const promptText = isAr
        ? `اكتب "${confirmText}" للتأكيد:`
        : `Type "${confirmText}" to confirm:`;
      const typed = window.prompt(promptText);
      if (typed !== confirmText) {
        showToast({
          variant: "warning",
          title: isAr ? "لم يتم التأكيد" : "Confirmation cancelled",
        });
        return;
      }
    }

    // 2. Reason prompt (for suspensions, refunds, etc.)
    let finalBody = body ?? {};
    if (requireReason) {
      const reason = window.prompt(
        reasonLabel ?? (isAr ? "السبب:" : "Reason:"),
      );
      if (!reason || !reason.trim()) {
        showToast({
          variant: "warning",
          title: isAr ? "السبب مطلوب" : "Reason is required",
        });
        return;
      }
      finalBody = { ...finalBody, reason: reason.trim() };
    }

    setLoading(true);
    try {
      const res = await fetch(href, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(finalBody),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        let msg = data.error ?? (isAr ? "فشل الإجراء" : "Action failed");
        if (data.error === "rate_limited") {
          msg = isAr ? `محاولات كثيرة. حاول بعد ${data.retryAfter ?? 60} ثانية.` : `Too many attempts. Try in ${data.retryAfter ?? 60}s.`;
        } else if (data.error === "forbidden") {
          msg = isAr ? "ليس لديك صلاحية" : "Not authorized";
        } else if (data.error === "not_found") {
          msg = isAr ? "غير موجود" : "Not found";
        } else if (data.error === "already_done") {
          msg = isAr ? "تم تنفيذ هذا الإجراء بالفعل" : "This action was already taken";
        }
        showToast({ variant: "danger", title: msg });
        return;
      }

      showToast({
        variant: "success",
        title: isAr ? "تم بنجاح" : "Success",
        description: data.message,
      });

      if (redirectTo) {
        router.push(redirectTo);
      } else if (refreshAfter) {
        router.refresh();
      }
    } catch {
      showToast({
        variant: "danger",
        title: isAr ? "خطأ في الشبكة" : "Network error",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Button
      variant={variant}
      size={size}
      onClick={handleClick}
      disabled={disabled || loading || isPending}
      icon={loading ? <Loader2 className="h-4 w-4 animate-spin" /> : icon}
      className={loading ? undefined : undefined}
    >
      {label}
    </Button>
  );
}
