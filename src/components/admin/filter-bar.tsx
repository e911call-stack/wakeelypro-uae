"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useCallback } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { Search, X } from "lucide-react";

interface FilterOption {
  label: string;
  value: string;
}

interface FilterSelectProps {
  label?: string;
  param: string;
  options: FilterOption[];
  defaultValue?: string;
  className?: string;
}

/**
 * A native <select> that syncs to the URL query string.
 * When the user changes the value, the page navigates to ?param=value.
 */
function FilterSelect({ label, param, options, defaultValue = "ALL", className }: FilterSelectProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const currentValue = searchParams.get(param) ?? defaultValue;

  const onChange = useCallback(
    (e: React.ChangeEvent<HTMLSelectElement>) => {
      const params = new URLSearchParams(searchParams.toString());
      if (e.target.value === defaultValue) {
        params.delete(param);
      } else {
        params.set(param, e.target.value);
      }
      params.delete("page"); // reset to page 1 on filter change
      router.push(`${pathname}?${params.toString()}`);
    },
    [router, pathname, searchParams, param, defaultValue],
  );

  return (
    <div className={cn("flex items-center gap-2", className)}>
      {label && <span className="text-xs font-medium text-ink-500">{label}</span>}
      <select
        value={currentValue}
        onChange={onChange}
        className="rounded-md border border-ink-200 bg-white px-3 py-1.5 text-sm text-ink-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

interface SearchInputProps {
  param: string;
  placeholder?: string;
  className?: string;
}

function SearchInput({ param, placeholder = "Search…", className }: SearchInputProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentValue = searchParams.get(param) ?? "";

  const onChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const params = new URLSearchParams(searchParams.toString());
    if (e.target.value) {
      params.set(param, e.target.value);
    } else {
      params.delete(param);
    }
    params.delete("page");
    router.push(`${pathname}?${params.toString()}`);
  };

  return (
    <div className={cn("relative", className)}>
      <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
      <Input
        type="text"
        value={currentValue}
        onChange={onChange}
        placeholder={placeholder}
        className="ps-9"
      />
      {currentValue && (
        <button
          type="button"
          onClick={() => {
            const params = new URLSearchParams(searchParams.toString());
            params.delete(param);
            router.push(`${pathname}?${params.toString()}`);
          }}
          className="absolute end-2 top-1/2 -translate-y-1/2 text-ink-400 hover:text-ink-700"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

export interface AdminFilterBarProps {
  children?: React.ReactNode;
}

/**
 * Admin filter bar — a horizontal row of filters + search.
 * Syncs all state to the URL query string (server-rendered pages pick it up).
 */
export function AdminFilterBar({ children }: AdminFilterBarProps) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-ink-200 bg-white p-3">
      {children}
    </div>
  );
}

export { FilterSelect, SearchInput };
