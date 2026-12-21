"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { useLocale } from "@/lib/locale-provider";
import {
  LayoutDashboard, Briefcase, FileText, HelpCircle, Scale,
  Calendar, Stethoscope, MessageSquare, CreditCard, Bell,
  User as UserIcon, Settings,
} from "lucide-react";
import type { SessionUser } from "@/lib/session-provider";

/**
 * User Legal Command Center sidebar.
 *
 * Mirrors the AdminSidebar / AttorneySidebar pattern: client component,
 * reads `usePathname()` to highlight the active route, RTL/LTR aware.
 *
 * Nav groups:
 *   - Overview: Home, Notifications
 *   - My Legal Journey: Matters, Documents, Questions
 *   - Find Help: Attorneys, Inquiries, Appointments, Consultations
 *   - Account: Messages, Payments, Profile, Settings
 *
 * Some items link to existing public routes (/matters, /lawyers, /appointments)
 * rather than /app/* equivalents — those routes are SEO-indexed and stay where
 * they are. The sidebar highlights them when active so the user has a
 * consistent nav regardless of which route the page lives at.
 */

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
      { href: "/app", labelAr: "لوحة القيادة", labelEn: "Home", icon: LayoutDashboard, badge: "ready" },
      { href: "/app/notifications", labelAr: "الإشعارات", labelEn: "Notifications", icon: Bell, badge: "ready" },
    ],
  },
  {
    titleAr: "رحلتي القانونية",
    titleEn: "My Legal Journey",
    items: [
      { href: "/matters", labelAr: "قضاياي", labelEn: "My Matters", icon: Briefcase, badge: "ready" },
      { href: "/app/documents", labelAr: "المستندات", labelEn: "Documents", icon: FileText, badge: "ready" },
      { href: "/app/questions", labelAr: "أسئلتي", labelEn: "My Questions", icon: HelpCircle, badge: "ready" },
    ],
  },
  {
    titleAr: "البحث عن مساعدة",
    titleEn: "Find Help",
    items: [
      { href: "/lawyers", labelAr: "ابحث عن محامٍ", labelEn: "Find Attorney", icon: Scale, badge: "ready" },
      { href: "/app/inquiries", labelAr: "طلباتي", labelEn: "Inquiries", icon: MessageSquare, badge: "ready" },
      { href: "/appointments", labelAr: "المواعيد", labelEn: "Appointments", icon: Calendar, badge: "ready" },
      { href: "/app/consultations", labelAr: "الاستشارات", labelEn: "Consultations", icon: Stethoscope, badge: "ready" },
    ],
  },
  {
    titleAr: "الحساب",
    titleEn: "Account",
    items: [
      { href: "/app/messages", labelAr: "الرسائل", labelEn: "Messages", icon: MessageSquare, badge: "ready" },
      { href: "/app/contracts", labelAr: "العقود", labelEn: "Contracts", icon: FileText, badge: "ready" },
      { href: "/app/payments", labelAr: "المدفوعات", labelEn: "Payments", icon: CreditCard, badge: "ready" },
      { href: "/app/subscription", labelAr: "الاشتراك", labelEn: "Subscription", icon: CreditCard, badge: "ready" },
      { href: "/app/profile", labelAr: "الملف الشخصي", labelEn: "Profile", icon: UserIcon, badge: "ready" },
      { href: "/app/settings", labelAr: "الإعدادات", labelEn: "Settings", icon: Settings, badge: "ready" },
    ],
  },
];

function isActive(href: string, pathname: string | null): boolean {
  if (href === "/app") return pathname === "/app";
  return pathname?.startsWith(href) ?? false;
}

export interface UserSidebarProps {
  user: Pick<SessionUser, "name" | "email">;
}

export function UserSidebar({ user }: UserSidebarProps) {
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
      {/* Brand */}
      <div className="flex h-16 items-center gap-2 border-b border-border px-5">
        <div className="grid h-9 w-9 place-items-center rounded-lg bg-gradient-to-br from-brand-600 to-brand-500 text-white shadow-sm">
          <Scale className="h-5 w-5" />
        </div>
        <div className="flex flex-col leading-tight">
          <span className="text-sm font-bold text-ink-900">{isAr ? "ويكيلي برو" : "WakeelyPro"}</span>
          <span className="text-[11px] text-ink-500">{isAr ? "مركزك القانوني" : "Legal Hub"}</span>
        </div>
      </div>

      {/* Nav */}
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

      {/* User footer */}
      <div className="border-t border-border px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-100 text-xs font-bold text-brand-700">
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
