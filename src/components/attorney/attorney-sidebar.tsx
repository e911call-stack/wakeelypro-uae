"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { useLocale } from "@/lib/locale-provider";
import {
  LayoutDashboard, Inbox, Users, MessageSquare, Calendar,
  Stethoscope, FileText, Star, BarChart3, Wallet, Bell, Settings,
  Scale, Clock,
} from "lucide-react";
import type { SessionUser } from "@/lib/session-provider";

interface NavItem {
  href: string;
  labelAr: string;
  labelEn: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: "ready" | "soon";
}

interface NavGroup {
  titleAr: string;
  titleEn: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    titleAr: "نظرة عامة",
    titleEn: "Overview",
    items: [
      { href: "/attorney", labelAr: "لوحة التحكم", labelEn: "Dashboard", icon: LayoutDashboard, badge: "ready" },
      { href: "/attorney/notifications", labelAr: "الإشعارات", labelEn: "Notifications", icon: Bell, badge: "ready" },
    ],
  },
  {
    titleAr: "العمل",
    titleEn: "Practice",
    items: [
      { href: "/attorney/inquiries", labelAr: "الطلبات", labelEn: "Inquiries", icon: Inbox, badge: "ready" },
      { href: "/attorney/clients", labelAr: "العملاء", labelEn: "Clients", icon: Users, badge: "ready" },
      { href: "/attorney/questions", labelAr: "أسئلة قانونية", labelEn: "Questions", icon: MessageSquare, badge: "ready" },
      { href: "/attorney/appointments", labelAr: "المواعيد", labelEn: "Appointments", icon: Calendar, badge: "ready" },
      { href: "/attorney/consultations", labelAr: "الاستشارات", labelEn: "Consultations", icon: Stethoscope, badge: "ready" },
    ],
  },
  {
    titleAr: "التواصل",
    titleEn: "Communication",
    items: [
      { href: "/attorney/messages", labelAr: "الرسائل", labelEn: "Messages", icon: MessageSquare, badge: "ready" },
      { href: "/attorney/documents", labelAr: "المستندات", labelEn: "Documents", icon: FileText, badge: "ready" },
    ],
  },
  {
    titleAr: "العملة",
    titleEn: "Business",
    items: [
      { href: "/attorney/profile", labelAr: "الملف الشخصي", labelEn: "Profile", icon: Scale, badge: "ready" },
      { href: "/attorney/calendar", labelAr: "التقويم", labelEn: "Calendar", icon: Clock, badge: "ready" },
      { href: "/attorney/reviews", labelAr: "التقييمات", labelEn: "Reviews", icon: Star, badge: "ready" },
      { href: "/attorney/analytics", labelAr: "التحليلات", labelEn: "Analytics", icon: BarChart3, badge: "ready" },
      { href: "/attorney/finance", labelAr: "الأرباح", labelEn: "Finance", icon: Wallet, badge: "ready" },
      { href: "/attorney/settings", labelAr: "الإعدادات", labelEn: "Settings", icon: Settings, badge: "ready" },
    ],
  },
];

function isActive(href: string, pathname: string | null): boolean {
  if (href === "/attorney") return pathname === "/attorney";
  return pathname?.startsWith(href) ?? false;
}

export interface AttorneySidebarProps {
  user: Pick<SessionUser, "name" | "email">;
}

export function AttorneySidebar({ user }: AttorneySidebarProps) {
  const pathname = usePathname();
  const { locale } = useLocale();
  const isAr = locale === "ar";

  return (
    <aside
      className={cn(
        "flex h-screen w-64 flex-col border-border bg-card",
        isAr ? "border-l" : "border-r",
      )}
      dir={isAr ? "rtl" : "ltr"}
    >
      <div className="flex h-16 items-center gap-2 border-b border-border px-5">
        <div className="grid h-9 w-9 place-items-center rounded-lg bg-gradient-to-br from-brand-600 to-brand-500 text-white shadow-sm">
          <Scale className="h-5 w-5" />
        </div>
        <div className="flex flex-col leading-tight">
          <span className="text-sm font-bold text-ink-900">{isAr ? "ويكيلي برو" : "WakeelyPro"}</span>
          <span className="text-[11px] text-ink-500">{isAr ? "مساحة المحامي" : "Attorney Workspace"}</span>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4">
        {NAV_GROUPS.map((group) => (
          <div key={group.titleEn} className="mb-5">
            <div className="mb-2 px-3 text-[10px] font-bold uppercase tracking-wider text-ink-400">
              {isAr ? group.titleAr : group.titleEn}
            </div>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const active = isActive(item.href, pathname);
                const Icon = item.icon;
                const soon = item.badge === "soon";
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={cn(
                        "group flex items-center gap-2.5 rounded-md px-3 py-2 text-[13px] font-medium transition-colors",
                        active ? "bg-brand-50 text-brand-700" : "text-ink-600 hover:bg-ink-50 hover:text-ink-900",
                        soon && !active && "text-ink-400 hover:text-ink-500",
                      )}
                    >
                      <Icon className={cn("h-4 w-4 shrink-0", active ? "text-brand-600" : "text-ink-400 group-hover:text-ink-500")} />
                      <span className="flex-1 truncate">{isAr ? item.labelAr : item.labelEn}</span>
                      {soon && (
                        <span className="rounded bg-ink-100 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-ink-500">
                          {isAr ? "قريباً" : "Soon"}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-border px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ink-100 text-xs font-bold text-ink-700">
            {(user.name || "?").slice(0, 1)}
          </div>
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate text-xs font-semibold text-ink-900">{user.name}</div>
            <div className="truncate text-[10px] text-ink-500">{user.email}</div>
          </div>
        </div>
      </div>
    </aside>
  );
}
