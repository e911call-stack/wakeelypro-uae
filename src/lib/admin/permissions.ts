/**
 * Staff permission constants + role → permission mapping.
 *
 * This module is safe to import from BOTH server and client components
 * (no "server-only" guard, no Prisma imports).
 *
 * A staff member's effective permissions are:
 *   (their staffRole's default permissions)
 *   ∪ (their StaffPermission entries with granted=true)
 *   − (their StaffPermission entries with granted=false)
 */

export const PERMISSIONS = {
  // Dashboard
  DASHBOARD_READ: "dashboard:read",

  // Users
  USERS_READ: "users:read",
  USERS_WRITE: "users:write",
  USERS_SUSPEND: "users:suspend",

  // Lawyers
  LAWYERS_READ: "lawyers:read",
  LAWYERS_APPROVE: "lawyers:approve",
  LAWYERS_SUSPEND: "lawyers:suspend",

  // Cases
  CASES_READ: "cases:read",
  CASES_WRITE: "cases:write",
  CASES_ASSIGN: "cases:assign",

  // Documents
  DOCUMENTS_READ: "documents:read",
  DOCUMENTS_MANAGE: "documents:manage",

  // Legal Agreements (Super Admin contracts control). Templates are
  // produced/edited/sent ONLY with contracts:manage (SUPER_ADMIN by
  // default); contracts:read lets an ADMIN view the sent-records ledger.
  CONTRACTS_READ: "contracts:read",
  CONTRACTS_MANAGE: "contracts:manage",

  // Analysis
  ANALYSIS_READ: "analysis:read",
  ANALYSIS_REVIEW: "analysis:review",

  // AI
  AI_READ: "ai:read",
  AI_MANAGE: "ai:manage",

  // Legal Knowledge
  LEGAL_CONTENT_READ: "legal_content:read",
  LEGAL_CONTENT_WRITE: "legal_content:write",
  LEGAL_CONTENT_PUBLISH: "legal_content:publish",

  // Operations
  APPOINTMENTS_READ: "appointments:read",
  APPOINTMENTS_MANAGE: "appointments:manage",

  // Payments
  PAYMENTS_READ: "payments:read",
  PAYMENTS_REFUND: "payments:refund",
  PAYMENTS_VERIFY: "payments:verify",

  // Moderation
  MODERATION_READ: "moderation:read",
  MODERATION_WRITE: "moderation:write",

  // Staff
  STAFF_MANAGE: "staff:manage",
  ROLES_MANAGE: "roles:manage",

  // Settings
  SETTINGS_READ: "settings:read",
  SETTINGS_WRITE: "settings:write",

  // System
  AUDIT_READ: "audit:read",
  SECURITY_MANAGE: "security:manage",
} as const;

export type Permission = typeof PERMISSIONS[keyof typeof PERMISSIONS];

export const STAFF_ROLES = [
  "SUPER_ADMIN",
  "ADMIN",
  "MODERATOR",
  "LEGAL_CONTENT_MANAGER",
  "LAWYER_MANAGER",
  "SUPPORT",
  "FINANCE",
  "ANALYST",
] as const;

export type StaffRole = (typeof STAFF_ROLES)[number];

/**
 * Role → default permissions mapping.
 * SUPER_ADMIN has ALL permissions.
 * Individual permissions can be overridden per-user via the StaffPermission table.
 */
export const ROLE_PERMISSIONS: Record<string, string[]> = {
  SUPER_ADMIN: Object.values(PERMISSIONS),

  ADMIN: [
    PERMISSIONS.DASHBOARD_READ,
    PERMISSIONS.USERS_READ, PERMISSIONS.USERS_WRITE, PERMISSIONS.USERS_SUSPEND,
    PERMISSIONS.LAWYERS_READ, PERMISSIONS.LAWYERS_APPROVE, PERMISSIONS.LAWYERS_SUSPEND,
    PERMISSIONS.CASES_READ, PERMISSIONS.CASES_WRITE, PERMISSIONS.CASES_ASSIGN,
    PERMISSIONS.DOCUMENTS_READ, PERMISSIONS.DOCUMENTS_MANAGE,
    // Agreements: ADMIN may view the sent-records ledger, but producing /
    // editing / sending contracts stays SUPER_ADMIN-only (contracts:manage).
    PERMISSIONS.CONTRACTS_READ,
    PERMISSIONS.ANALYSIS_READ, PERMISSIONS.ANALYSIS_REVIEW,
    PERMISSIONS.AI_READ,
    PERMISSIONS.LEGAL_CONTENT_READ, PERMISSIONS.LEGAL_CONTENT_WRITE,
    PERMISSIONS.APPOINTMENTS_READ, PERMISSIONS.APPOINTMENTS_MANAGE,
    PERMISSIONS.PAYMENTS_READ,
    PERMISSIONS.MODERATION_READ, PERMISSIONS.MODERATION_WRITE,
    PERMISSIONS.SETTINGS_READ,
    PERMISSIONS.AUDIT_READ,
  ],

  MODERATOR: [
    PERMISSIONS.DASHBOARD_READ,
    PERMISSIONS.USERS_READ,
    PERMISSIONS.MODERATION_READ, PERMISSIONS.MODERATION_WRITE,
    PERMISSIONS.ANALYSIS_READ, PERMISSIONS.ANALYSIS_REVIEW,
  ],

  LEGAL_CONTENT_MANAGER: [
    PERMISSIONS.DASHBOARD_READ,
    PERMISSIONS.LEGAL_CONTENT_READ, PERMISSIONS.LEGAL_CONTENT_WRITE, PERMISSIONS.LEGAL_CONTENT_PUBLISH,
    PERMISSIONS.ANALYSIS_READ,
    PERMISSIONS.AI_READ,
  ],

  LAWYER_MANAGER: [
    PERMISSIONS.DASHBOARD_READ,
    PERMISSIONS.LAWYERS_READ, PERMISSIONS.LAWYERS_APPROVE, PERMISSIONS.LAWYERS_SUSPEND,
    PERMISSIONS.APPOINTMENTS_READ,
  ],

  SUPPORT: [
    PERMISSIONS.DASHBOARD_READ,
    PERMISSIONS.USERS_READ,
    PERMISSIONS.CASES_READ,
    PERMISSIONS.APPOINTMENTS_READ,
  ],

  FINANCE: [
    PERMISSIONS.DASHBOARD_READ,
    PERMISSIONS.PAYMENTS_READ, PERMISSIONS.PAYMENTS_REFUND, PERMISSIONS.PAYMENTS_VERIFY,
  ],

  ANALYST: [
    PERMISSIONS.DASHBOARD_READ,
    PERMISSIONS.USERS_READ,
    PERMISSIONS.AI_READ,
    PERMISSIONS.ANALYSIS_READ,
    PERMISSIONS.AUDIT_READ,
  ],
};

/**
 * Human-readable labels for each permission (Arabic + English).
 */
export const PERMISSION_LABELS: Record<string, { ar: string; en: string }> = {
  "dashboard:read": { ar: "عرض لوحة التحكم", en: "View dashboard" },
  "users:read": { ar: "عرض المستخدمين", en: "View users" },
  "users:write": { ar: "تعديل المستخدمين", en: "Edit users" },
  "users:suspend": { ar: "إيقاف المستخدمين", en: "Suspend users" },
  "lawyers:read": { ar: "عرض المحامين", en: "View lawyers" },
  "lawyers:approve": { ar: "توثيق المحامين", en: "Approve lawyers" },
  "lawyers:suspend": { ar: "إيقاف المحامين", en: "Suspend lawyers" },
  "cases:read": { ar: "عرض القضايا", en: "View cases" },
  "cases:write": { ar: "تعديل القضايا", en: "Edit cases" },
  "cases:assign": { ar: "إسناد القضايا", en: "Assign cases" },
  "documents:read": { ar: "عرض المستندات", en: "View documents" },
  "documents:manage": { ar: "إدارة المستندات", en: "Manage documents" },
  "contracts:read": { ar: "عرض سجل العقود المرسلة", en: "View sent contracts ledger" },
  "contracts:manage": { ar: "إنشاء وإرسال العقود والاتفاقيات", en: "Create & send legal agreements" },
  "analysis:read": { ar: "عرض التحليلات", en: "View analyses" },
  "analysis:review": { ar: "مراجعة التحليلات", en: "Review analyses" },
  "ai:read": { ar: "عرض الذكاء الاصطناعي", en: "View AI" },
  "ai:manage": { ar: "إدارة الذكاء الاصطناعي", en: "Manage AI" },
  "legal_content:read": { ar: "عرض المحتوى القانوني", en: "View legal content" },
  "legal_content:write": { ar: "تعديل المحتوى القانوني", en: "Edit legal content" },
  "legal_content:publish": { ar: "نشر المحتوى القانوني", en: "Publish legal content" },
  "appointments:read": { ar: "عرض المواعيد", en: "View appointments" },
  "appointments:manage": { ar: "إدارة المواعيد", en: "Manage appointments" },
  "payments:read": { ar: "عرض المدفوعات", en: "View payments" },
  "payments:refund": { ar: "استرداد المدفوعات", en: "Refund payments" },
  "payments:verify": { ar: "التحقق من المدفوعات", en: "Verify payments" },
  "moderation:read": { ar: "عرض البلاغات", en: "View reports" },
  "moderation:write": { ar: "إدارة البلاغات", en: "Manage reports" },
  "staff:manage": { ar: "إدارة الموظفين", en: "Manage staff" },
  "roles:manage": { ar: "إدارة الأدوار", en: "Manage roles" },
  "settings:read": { ar: "عرض الإعدادات", en: "View settings" },
  "settings:write": { ar: "تعديل الإعدادات", en: "Edit settings" },
  "audit:read": { ar: "عرض سجل التدقيق", en: "View audit log" },
  "security:manage": { ar: "إدارة الأمان", en: "Manage security" },
};

/**
 * Human-readable labels for each staff role.
 */
export const ROLE_LABELS: Record<string, { ar: string; en: string }> = {
  SUPER_ADMIN: { ar: "المدير العام", en: "Super Admin" },
  ADMIN: { ar: "مدير", en: "Admin" },
  MODERATOR: { ar: "مشرف محتوى", en: "Moderator" },
  LEGAL_CONTENT_MANAGER: { ar: "مدير المحتوى القانوني", en: "Legal Content Manager" },
  LAWYER_MANAGER: { ar: "مدير المحامين", en: "Lawyer Manager" },
  SUPPORT: { ar: "دعم", en: "Support" },
  FINANCE: { ar: "مالية", en: "Finance" },
  ANALYST: { ar: "محلل", en: "Analyst" },
};
