"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { useLocale } from "@/lib/locale-provider";
import {
  LayoutDashboard,
  Users,
  Scale,
  Briefcase,
  FileText,
  Sparkles,
  BookOpen,
  CreditCard,
  Flag,
  ShieldCheck,
  UserCog,
  Settings,
  History,
  Activity,
  Bell,
  Gavel,
  Database,
  KeyRound,
  Star,
  FileSignature,
} from "lucide-react";
import type { SessionUser } from "@/lib/session-provider";

interface NavItem {
  href: string;
  labelAr: string;
  labelEn: string;
  icon: React.ComponentType<{ className?: string }>;
  phase?: number; // when this section will be built (undefined = already built)
  badge?: "ready" | "soon";
  /** Permission required to see this nav item. If omitted, visible to all admins. */
  permission?: string;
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
      // Dashboard is always visible — any ADMIN can see the Command Center.
      { href: "/admin", labelAr: "مركز القيادة", labelEn: "Command Center", icon: LayoutDashboard, badge: "ready" },
      { href: "/admin/audit", labelAr: "سجل التدقيق", labelEn: "Audit Log", icon: History, badge: "ready", permission: "audit:read" },
      { href: "/admin/system", labelAr: "صحة النظام", labelEn: "System Health", icon: Activity, badge: "ready", permission: "security:manage" },
    ],
  },
  {
    titleAr: "الأشخاص",
    titleEn: "People",
    items: [
      { href: "/admin/users", labelAr: "المستخدمون", labelEn: "Users", icon: Users, badge: "ready", permission: "users:read" },
      { href: "/admin/lawyers", labelAr: "المحامون", labelEn: "Lawyers", icon: Scale, badge: "ready", permission: "lawyers:read" },
      { href: "/admin/staff", labelAr: "الموظفون", labelEn: "Staff", icon: UserCog, badge: "ready", permission: "staff:manage" },
      { href: "/admin/roles", labelAr: "الأدوار والصلاحيات", labelEn: "Roles & Permissions", icon: KeyRound, badge: "ready", permission: "roles:manage" },
    ],
  },
  {
    titleAr: "القانون والتحليل",
    titleEn: "Legal & Analysis",
    items: [
      { href: "/admin/cases", labelAr: "القضايا", labelEn: "Cases", icon: Briefcase, badge: "ready", permission: "cases:read" },
      { href: "/admin/documents", labelAr: "المستندات", labelEn: "Documents", icon: FileText, badge: "ready", permission: "documents:read" },
      { href: "/admin/contracts", labelAr: "العقود والاتفاقيات", labelEn: "Contracts & Agreements", icon: FileSignature, badge: "ready", permission: "contracts:read" },
      { href: "/admin/legal-analysis", labelAr: "التحليل القانوني", labelEn: "Legal Analysis", icon: Sparkles, badge: "ready", permission: "analysis:read" },
      { href: "/admin/ai", labelAr: "الذكاء الاصطناعي", labelEn: "AI Governance", icon: Gavel, badge: "ready", permission: "ai:read" },
      { href: "/admin/law", labelAr: "قاعدة المعرفة القانونية", labelEn: "Legal Knowledge", icon: BookOpen, badge: "ready", permission: "legal_content:read" },
      // Already-built admin pages (kept working inside the new shell)
      { href: "/admin/knowledge", labelAr: "إدارة المعرفة (QA)", labelEn: "Knowledge (QA)", icon: BookOpen, badge: "ready", permission: "legal_content:read" },
      { href: "/admin/questions", labelAr: "أسئلة قانونية", labelEn: "Legal Questions", icon: MessageSquareIcon, badge: "ready", permission: "moderation:read" },
      { href: "/admin/services", labelAr: "الخدمات", labelEn: "Services", icon: Briefcase, badge: "ready", permission: "legal_content:read" },
      { href: "/admin/procedures", labelAr: "الإجراءات", labelEn: "Procedures", icon: ClipboardListIcon, badge: "ready", permission: "legal_content:read" },
      { href: "/admin/ai-audit", labelAr: "تدقيق الذكاء الاصطناعي", labelEn: "AI Audit", icon: Sparkles, badge: "ready", permission: "ai:read" },
    ],
  },
  {
    titleAr: "العمليات",
    titleEn: "Operations",
    items: [
      { href: "/admin/appointments", labelAr: "المواعيد", labelEn: "Appointments", icon: CalendarIcon, badge: "ready", permission: "appointments:read" },
      { href: "/admin/consultations", labelAr: "الاستشارات", labelEn: "Consultations", icon: MessageSquareIcon, badge: "ready", permission: "appointments:read" },
      { href: "/admin/leads", labelAr: "الطلبات", labelEn: "Leads", icon: Flag, badge: "ready", permission: "appointments:read" },
      { href: "/admin/payments", labelAr: "المدفوعات", labelEn: "Payments", icon: CreditCard, badge: "ready", permission: "payments:read" },
      { href: "/admin/moderation", labelAr: "الإشراف", labelEn: "Moderation", icon: Flag, badge: "ready", permission: "moderation:read" },
      { href: "/admin/reviews", labelAr: "التقييمات", labelEn: "Reviews", icon: Star, badge: "ready", permission: "moderation:read" },
      { href: "/admin/notifications", labelAr: "الإشعارات", labelEn: "Notifications", icon: Bell, phase: 13, badge: "soon", permission: "settings:read" },
    ],
  },
  {
    titleAr: "النظام",
    titleEn: "System",
    items: [
      { href: "/admin/security", labelAr: "الأمان", labelEn: "Security", icon: ShieldCheck, badge: "ready", permission: "security:manage" },
      { href: "/admin/settings", labelAr: "الإعدادات", labelEn: "Settings", icon: Settings, badge: "ready", permission: "settings:read" },
      { href: "/admin/bootstrap", labelAr: "تهيئة المنصة", labelEn: "Bootstrap", icon: Database, badge: "ready", permission: "security:manage" },
    ],
  },
];

// Local imports for icons used above (kept here to avoid cluttering the main import block)
import { MessageSquare as MessageSquareIcon, Calendar as CalendarIcon, ClipboardList as ClipboardListIcon } from "lucide-react";

function isActive(href: string, pathname: string | null): boolean {
  if (href === "/admin") return pathname === "/admin";
  return pathname?.startsWith(href) ?? false;
}

export interface AdminSidebarProps {
  user: Pick<SessionUser, "name" | "email">;
  /** Effective staffRole (e.g. "SUPER_ADMIN", "FINANCE"). Displayed in the footer. */
  staffRole?: string;
  /** Effective permission set — used to hide nav items the user lacks permission for. */
  permissions?: ReadonlySet<string>;
}

export function AdminSidebar({ user, staffRole, permissions }: AdminSidebarProps) {
  const pathname = usePathname();
  const { locale } = useLocale();
  const isAr = locale === "ar";

  // Filter nav items by the user's effective permissions.
  // Items without a `permission` field are always shown (e.g. Command Center).
  // Empty/undefined permissions set = treat as "no items have permission reqs"
  // (super_admin path — they have all permissions so nothing gets filtered).
  const canSee = (item: NavItem): boolean => {
    if (!item.permission) return true;
    if (!permissions) return true; // fallback if permissions weren't passed
    return permissions.has(item.permission);
  };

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
          <span className="text-sm font-bold text-ink-900">
            {isAr ? "ويكيلي برو" : "WakeelyPro"}
          </span>
          <span className="text-[11px] text-ink-500">
            {isAr ? "مركز التحكم" : "Control Center"}
          </span>
        </div>
      </div>

      {/* Nav scroll area */}
      <nav className="flex-1 overflow-y-auto px-3 py-4">
        {NAV_GROUPS.map((group) => {
          // Filter items by permission. Hide the whole group if no items remain.
          const visibleItems = group.items.filter(canSee);
          if (visibleItems.length === 0) return null;
          return (
            <div key={group.titleEn} className="mb-5">
              <div className="mb-2 px-3 text-[10px] font-bold uppercase tracking-wider text-ink-400">
                {isAr ? group.titleAr : group.titleEn}
              </div>
              <ul className="space-y-0.5">
                {visibleItems.map((item) => {
                  const active = isActive(item.href, pathname);
                  const Icon = item.icon;
                  const soon = item.badge === "soon";
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        className={cn(
                          "group flex items-center gap-2.5 rounded-md px-3 py-2 text-[13px] font-medium transition-colors",
                          active
                            ? "bg-brand-50 text-brand-700"
                            : "text-ink-600 hover:bg-ink-50 hover:text-ink-900",
                          soon && !active && "text-ink-400 hover:text-ink-500",
                        )}
                      >
                        <Icon className={cn("h-4 w-4 shrink-0", active ? "text-brand-600" : "text-ink-400 group-hover:text-ink-500")} />
                        <span className="flex-1 truncate">
                          {isAr ? item.labelAr : item.labelEn}
                        </span>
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
          );
        })}
      </nav>

      {/* User footer */}
      <div className="border-t border-border px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ink-100 text-xs font-bold text-ink-700">
            {(user.name || "?").slice(0, 1)}
          </div>
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate text-xs font-semibold text-ink-900">{user.name}</div>
            <div className="flex items-center gap-1.5">
              <div className="truncate text-[10px] text-ink-500">{user.email}</div>
              {staffRole && (
                <span className="shrink-0 rounded bg-brand-50 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-brand-700">
                  {staffRole}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
