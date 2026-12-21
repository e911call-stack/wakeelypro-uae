"use client";

import {useRouter, useSearchParams, usePathname} from "next/navigation";
import {Button} from "@/components/ui/button";
import {ChevronLeft, ChevronRight} from "lucide-react";
import {useLocale} from "@/lib/locale-provider";

export interface PaginationProps {
  page: number;
  totalPages: number;
}

/**
 * URL-synced pagination. Reads `page` from the query string, navigates to
 * `?page=N` when a button is clicked. Server component re-fetches with the
 * new page.
 */
export function AdminPagination({ page, totalPages }: PaginationProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { locale } = useLocale();
  const isAr = locale === "ar";

  if (totalPages <= 1) return null;

  const goTo = (p: number) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("page", String(p));
    router.push(`${pathname}?${params.toString()}`);
  };

  const PrevIcon = isAr ? ChevronRight : ChevronLeft;
  const NextIcon = isAr ? ChevronLeft : ChevronRight;

  return (
    <div className="mt-6 flex items-center justify-between">
      <p className="text-xs text-ink-500">
        {isAr ? `صفحة ${page} من ${totalPages}` : `Page ${page} of ${totalPages}`}
      </p>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => goTo(page - 1)}
          disabled={page <= 1}
          icon={<PrevIcon className="h-3.5 w-3.5" />}
        >
          {isAr ? "السابق" : "Prev"}
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => goTo(page + 1)}
          disabled={page >= totalPages}
          iconEnd={<NextIcon className="h-3.5 w-3.5" />}
        >
          {isAr ? "التالي" : "Next"}
        </Button>
      </div>
    </div>
  );
}
