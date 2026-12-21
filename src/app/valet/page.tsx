'use client'

import {useEffect, useState, useCallback, useRef} from 'react'
import {useValetStore, type ValetState} from '@/lib/valet-store'
import {useSession} from '@/lib/session-provider'
import {useToast} from '@/hooks/use-toast'
import {useIsMobile} from '@/hooks/use-mobile'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {Button} from '@/components/ui/button'
import {Badge} from '@/components/ui/badge'
import {Input} from '@/components/ui/input'
import {Textarea} from '@/components/ui/textarea'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/table'
import {Tabs, TabsContent, TabsList, TabsTrigger} from '@/components/ui/tabs'
import {Progress} from '@/components/ui/progress'
import {Separator} from '@/components/ui/separator'
import {ScrollArea} from '@/components/ui/scroll-area'
import {Sheet, SheetContent, SheetTrigger} from '@/components/ui/sheet'
import {Alert, AlertDescription, AlertTitle} from '@/components/ui/alert'
import {Skeleton} from '@/components/ui/skeleton'
import {Switch} from '@/components/ui/switch'
import {Label} from '@/components/ui/label'
import {Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription} from '@/components/ui/dialog'
import {TooltipProvider} from '@/components/ui/tooltip'
import {downloadDocumentPdf, printDocument} from '@/lib/valet-pdf'
import {LayoutDashboard, Briefcase, FileText, Files, Search, Shield, Clock, AlertTriangle, ChevronLeft, ChevronRight, Plus, Eye, CheckCircle, XCircle, Download, Send, Users, Calendar, Tag, ArrowRight, ArrowLeft, Menu, Crown, Bell, User, X, CircleDot, FileEdit, Copy, Trash2, RotateCcw, Printer, Save, AlertCircle} from 'lucide-react'

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */
interface DashboardData {
  openCases: number; pendingReview: number; upcomingHearings: any[];
  urgentDeadlines: any[]; highRiskCases: any[]; recentDocuments: any[];
  recentExports: any[]; overdueTasks: any[]; totalDocuments: number;
  lawyerName?: string
}

interface ValetCase {
  id: string; internalNumber: string; courtCaseNumber?: string | null;
  caseType: string; courtName?: string | null; courtLevel?: string | null;
  emirate?: string | null; judgeName?: string | null; clientName: string;
  clientRole?: string | null; clientIdNumber?: string | null; clientContact?: string | null;
  opponents?: string | null; responsibleLawyer?: string | null; poaNumber?: string | null;
  poaDate?: string | null; subject?: string | null; claimAmount?: number | null;
  claimCurrency?: string; openedAt: string; nextHearingDate?: string | null;
  legalDeadline?: string | null; status: string; riskLevel: string;
  notes?: string | null; tags?: string | null; createdAt: string; updatedAt: string;
  parties?: CaseParty[]; documents?: any[]; hearings?: any[]; deadlines?: any[];
  tasks?: any[]; attachments?: any[]; _count?: { documents: number; hearings: number; tasks: number; deadlines: number };
}

interface CaseParty { id: string; name: string; role: string; type?: string | null; idNumber?: string | null; contact?: string | null; notes?: string | null }

interface LegalTemplate {
  id: string; name: string; nameEn?: string | null; description?: string | null;
  category: string; subCategory?: string | null; riskLevel: string; status: string;
  headerTemplate?: string | null; bodyTemplate: string; footerTemplate?: string | null;
  disclaimer?: string | null; reviewNotes?: string | null; usageCount: number;
  fields?: TemplateField[]; _count?: { fields: number; documents: number };
}

interface TemplateField {
  id: string; label: string; labelEn?: string | null; fieldType: string;
  placeholder?: string | null; defaultValue?: string | null; options?: string | null;
  validation?: string | null; conditionalOn?: string | null; sortOrder: number; isRequired: boolean;
}

interface ValetDocument {
  id: string; caseId: string | null; templateId?: string | null; workspaceId: string;
  title: string; docType?: string | null; status: string; content?: string | null;
  riskLevel?: string | null; confidentiality: string; currentVersion: number;
  approvedById?: string | null; approvedAt?: string | null; exportedAt?: string | null;
  exportedFormat?: string | null; draftDisclaimer: string; createdAt: string; updatedAt: string;
  case?: { id: string; internalNumber: string; clientName: string; courtName?: string | null; courtCaseNumber?: string | null };
  template?: { id: string; name: string; category: string; disclaimer?: string | null };
  versions?: any[]; comments?: any[]; approvals?: any[];
  _count?: { versions: number; comments: number; approvals: number };
}

/* Case-to-field mapping for auto-population */
const CASE_FIELD_MAP: Record<string, keyof ValetCase> = {
  clientName: 'clientName',
  clientRole: 'clientRole',
  clientIdNumber: 'clientIdNumber',
  courtName: 'courtName',
  courtCaseNumber: 'courtCaseNumber',
  caseType: 'caseType',
  judgeName: 'judgeName',
  subject: 'subject',
  opponents: 'opponents',
  responsibleLawyer: 'responsibleLawyer',
  poaNumber: 'poaNumber',
  emirate: 'emirate',
}

/* Field labels that map to case fields for auto-detection */
const FIELD_AUTO_MAP: Record<string, string> = {
  'الموكل': 'clientName', 'اسم الموكل': 'clientName', 'المدعي': 'clientName',
  'صفة الموكل': 'clientRole', 'صفة المدعي': 'clientRole',
  'رقم الهوية': 'clientIdNumber', 'رقم بطاقة الموكل': 'clientIdNumber',
  'المحكمة': 'courtName', 'اسم المحكمة': 'courtName',
  'رقم الدعوى': 'courtCaseNumber', 'رقم القضية': 'courtCaseNumber',
  'نوع القضية': 'caseType', 'نوع الدعوى': 'caseType',
  'القاضي': 'judgeName', 'اسم القاضي': 'judgeName',
  'موضوع الدعوى': 'subject', 'موضوع القضية': 'subject', 'الموضوع': 'subject',
  'الخصم': 'opponents', 'أسماء الخصوم': 'opponents', 'اسم الخصم': 'opponents',
  'المحامي': 'responsibleLawyer', 'اسم المحامي': 'responsibleLawyer',
  'رقم الوكالة': 'poaNumber',
  'الإمارة': 'emirate',
}

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */
const formatDate = (d?: string | null) => {
  if (!d) return '—'
  try { return new Date(d).toLocaleDateString('ar-AE', { year: 'numeric', month: 'short', day: 'numeric' }) } catch { return d }
}
const formatDateTime = (d: string) => {
  try { return new Date(d).toLocaleDateString('ar-AE', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) } catch { return d }
}
const statusColor = (s: string) => {
  const m: Record<string, string> = {
    'جديدة': 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200',
    'قيد الإعداد': 'bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-200',
    'قيد المراجعة': 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200',
    'قائمة': 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200',
    'بانتظار جلسة': 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200',
    'مغلقة': 'bg-ink-100 text-ink-500 ring-1 ring-inset ring-ink-200',
    'مؤرشفة': 'bg-ink-100 text-ink-400 ring-1 ring-inset ring-ink-200',
    'مسودة': 'bg-ink-100 text-ink-600 ring-1 ring-inset ring-ink-200',
    'بانتظار معلومات': 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200',
    'معتمد داخلياً': 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200',
    'جاهز للتصدير': 'bg-accent-50 text-accent-700 ring-1 ring-inset ring-accent-200',
    'تم تصديره': 'bg-brand-50 text-brand-600 ring-1 ring-inset ring-brand-200',
    'تم تقديمه': 'bg-emerald-50 text-emerald-600 ring-1 ring-inset ring-emerald-200',
    'بانتظار مراجعة': 'bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-200',
  }
  return m[s] || 'bg-ink-100 text-ink-700 ring-1 ring-inset ring-ink-200'
}
const riskColor = (r: string) => {
  const m: Record<string, string> = { 'منخفضة': 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200', 'متوسطة': 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200', 'عالية': 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200', 'عاجلة': 'bg-rose-50 text-rose-800 ring-1 ring-inset ring-rose-300' }
  return m[r] || 'bg-ink-100 text-ink-700 ring-1 ring-inset ring-ink-200'
}
const roleColor = (r: string) => {
  const m: Record<string, string> = { 'موكل': 'bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-200', 'خصم': 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200', 'شاهد': 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200', 'طرف ثالث': 'bg-ink-100 text-ink-600 ring-1 ring-inset ring-ink-200' }
  return m[r] || 'bg-ink-100 text-ink-600 ring-1 ring-inset ring-ink-200'
}
const _docStatusColor = (s: string) => {
  const m: Record<string, string> = {
    'مسودة': 'bg-ink-100 text-ink-600 ring-1 ring-inset ring-ink-200',
    'بانتظار معلومات': 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200',
    'بانتظار مراجعة': 'bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-200',
    'معتمد داخلياً': 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200',
    'جاهز للتصدير': 'bg-accent-50 text-accent-700 ring-1 ring-inset ring-accent-200',
    'تم تصديره': 'bg-brand-50 text-brand-600 ring-1 ring-inset ring-brand-200',
    'تم تقديمه': 'bg-emerald-50 text-emerald-600 ring-1 ring-inset ring-emerald-200',
  }
  return m[s] || 'bg-ink-100 text-ink-700 ring-1 ring-inset ring-ink-200'
}
const _confidentialityColor = (c: string) => {
  const m: Record<string, string> = {
    'سري': 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200',
    'سري للغاية': 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200',
  }
  return m[c] || 'bg-ink-100 text-ink-500 ring-1 ring-inset ring-ink-200'
}
const fetcher = (url: string, init?: RequestInit) => fetch(url, init).then(r => {
  if (!r.ok) {
    // If the session is gone (or never existed), bounce to login instead of
    // surfacing a confusing "failed to load" toast. The middleware should
    // already redirect unauthenticated browser visits to /valet, but this
    // catches the case where the session expires while the page is open.
    if (r.status === 401 && typeof window !== 'undefined') {
      const loginUrl = `/auth/login?callbackUrl=${encodeURIComponent(window.location.pathname + window.location.search)}`
      window.location.href = loginUrl
    }
    throw new Error(`HTTP ${r.status}`)
  }
  return r.json()
})

const CATEGORIES = ['الكل', 'المرافعات الحقوقية', 'الطلبات القضائية', 'الطعون', 'التنفيذ', 'الجزائي', 'الأحوال الشخصية', 'العمل والضمان', 'العقود التجارية', 'الشكاوى والإنذارات']

const CASE_TYPES = ['حقوقية', 'جزائية', 'عمالية', 'شرعية', 'تنفيذ', 'إدارية', 'تجارية', 'عقارية', 'أخرى']
const CASE_STATUSES = ['جديدة', 'قيد الإعداد', 'قيد المراجعة', 'قائمة', 'بانتظار جلسة', 'مغلقة', 'مؤرشفة']
const DOC_STATUSES = ['مسودة', 'بانتظار معلومات', 'بانتظار مراجعة', 'معتمد داخلياً', 'جاهز للتصدير', 'تم تصديره']
const AUDIT_ACTIONS = ['CREATE_CASE', 'UPDATE_CASE', 'ARCHIVE_CASE', 'CREATE_DOCUMENT', 'UPDATE_DOCUMENT', 'SUBMIT_FOR_REVIEW', 'APPROVE_DOCUMENT', 'REQUEST_CHANGES', 'EXPORT_DOCUMENT']

/* ------------------------------------------------------------------ */
/*  Sidebar Panel (extracted from render to fix static-components rule) */
/* ------------------------------------------------------------------ */
function SidebarPanel({ navItems }: { navItems: { key: string; label: string; icon: any }[] }) {
  const store = useValetStore()
  const isMobile = useIsMobile()
  return (
    <div className="flex flex-col h-full">
      <div className="p-4 flex items-center gap-3 border-b border-brand-800 bg-brand-900">
        <div className="w-10 h-10 rounded-xl bg-brand-700 flex items-center justify-center">
          <Briefcase className="w-5 h-5 text-white" />
        </div>
        <div className="flex-1 min-w-0">
          <h2 className="text-sm font-bold text-white truncate">حافظة وثائق المحامي</h2>
          <p className="text-xs text-white/60">Lawyer Documents Valet</p>
        </div>
        {isMobile && (
          <Button variant="ghost" size="icon" className="text-white/80 hover:bg-white/10" onClick={() => store.setSidebarOpen(false)}>
            <X className="w-5 h-5" />
          </Button>
        )}
      </div>
      <ScrollArea className="flex-1 py-3 px-2">
        <nav className="space-y-1">
          {navItems.map(item => {
            const Icon = item.icon
            const active = store.currentView === item.key ||
              (item.key === 'cases' && (store.currentView === 'case-detail' || store.currentView === 'case-new')) ||
              (item.key === 'documents' && store.currentView === 'document-edit') ||
              (item.key === 'templates' && store.currentView === 'template-fill')
            return (
              <button
                key={item.key}
                onClick={() => store.setCurrentView(item.key as ValetState['currentView'])}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-all ${
                  active
                    ? 'bg-brand-700 text-white font-semibold shadow-lg shadow-brand-900/50'
                    : 'text-white/80 hover:bg-white/10 hover:text-white transition-colors'
                }`}
              >
                <Icon className="w-5 h-5 flex-shrink-0" />
                <span>{item.label}</span>
              </button>
            )
          })}
        </nav>
      </ScrollArea>
      <div className="p-3 border-t border-brand-800">
        <div className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg bg-white/5">
          <Crown className="w-5 h-5 text-amber-500" />
          <div>
            <p className="text-xs font-semibold text-white">خطة احترافي</p>
            <p className="text-[10px] text-white/50">49.90 درهم / شهرياً</p>
          </div>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Main Page                                                          */
/* ------------------------------------------------------------------ */
export default function ValetPage() {
  const store = useValetStore()
  const isMobile = useIsMobile()
  useToast() // toast unused in this subtree
  const { user } = useSession()
  // Display name resolves from the session; falls back to a generic label
  // so the header never shows a hardcoded name.
  const lawyerDisplayName = user?.name || 'محامي'

  // close sidebar on mobile navigation (store object is a zustand snapshot;
  // re-running is idempotent — setSidebarOpen(false) on an already-closed sidebar is a no-op)
  useEffect(() => { if (isMobile) store.setSidebarOpen(false) }, [store, isMobile])

  /* ---- Sidebar Navigation ---- */
  const navItems = [
    { key: 'dashboard' as const, label: 'لوحة التحكم', icon: LayoutDashboard },
    { key: 'cases' as const, label: 'القضايا', icon: Briefcase },
    { key: 'templates' as const, label: 'النماذج القانونية', icon: FileText },
    { key: 'documents' as const, label: 'المستندات', icon: Files },
    { key: 'audit-log' as const, label: 'سجل التدقيق', icon: Shield },
    { key: 'search' as const, label: 'البحث', icon: Search },
  ]

  /* ---- Header ---- */
  const [headerSearch, setHeaderSearch] = useState('')

  const doHeaderSearch = () => {
    if (headerSearch.trim()) {
      store.setCurrentView('search')
      setTimeout(() => {
        const el = document.getElementById('main-search-input')
        if (el) { const nativeInputValueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set; nativeInputValueSetter?.call(el, headerSearch); el.dispatchEvent(new Event('input', { bubbles: true })) }
      }, 100)
    }
  }

  /* ================================================================ */
  /*  RENDER                                                           */
  /* ================================================================ */
  return (
    <TooltipProvider>
    <div className="flex h-screen bg-ink-50/50">
      {/* Desktop Sidebar */}
      {!isMobile && store.sidebarOpen && (
        <aside className="w-64 flex-shrink-0 bg-brand-950 flex flex-col overflow-hidden">
          <SidebarPanel navItems={navItems} />
        </aside>
      )}

      {/* Main Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="h-14 border-b border-border bg-card flex items-center gap-3 px-4 flex-shrink-0">
          {!isMobile && (
            <Button variant="ghost" size="icon" onClick={store.toggleSidebar} className="text-muted-foreground">
              <ChevronRight className={`w-5 h-5 transition-transform ${!store.sidebarOpen ? 'rotate-180' : ''}`} />
            </Button>
          )}
          {isMobile && (
            <Sheet open={store.sidebarOpen} onOpenChange={store.setSidebarOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon"><Menu className="w-5 h-5" /></Button>
              </SheetTrigger>
              <SheetContent side="right" className="w-72 p-0 bg-brand-950 text-white border-brand-800">
                <SidebarPanel navItems={navItems} />
              </SheetContent>
            </Sheet>
          )}
          <div className="flex items-center gap-2 ml-2">
            <Briefcase className="w-5 h-5 text-brand-600" />
            <h1 className="text-sm font-bold text-foreground hidden sm:block">حافظة وثائق المحامي</h1>
          </div>
          <div className="flex-1 max-w-md mx-4">
            <div className="relative">
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="بحث سريع في القضايا والمستندات..."
                value={headerSearch}
                onChange={e => setHeaderSearch(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && doHeaderSearch()}
                className="pr-9 h-9 text-sm bg-ink-50 border-ink-300 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" className="relative text-muted-foreground">
              <Bell className="w-5 h-5" />
              <span className="absolute top-1 left-1 w-2.5 h-2.5 bg-rose-500 rounded-full border-2 border-card" />
            </Button>
            <div className="flex items-center gap-2 pr-2 border-r border-border">
              <div className="w-8 h-8 rounded-full bg-brand-600 flex items-center justify-center">
                <User className="w-4 h-4 text-white" />
              </div>
              <span className="text-xs font-medium hidden sm:block">{lawyerDisplayName}</span>
            </div>
          </div>
        </header>

        {/* Content Area */}
        <main className="flex-1 overflow-y-auto p-4 md:p-6 scrollbar-thin animate-fade-in">
          {store.currentView === 'dashboard' && <DashboardView />}
          {store.currentView === 'cases' && <CasesView />}
          {store.currentView === 'case-detail' && store.selectedCaseId && <CaseDetailView caseId={store.selectedCaseId} />}
          {store.currentView === 'case-new' && <CaseNewView />}
          {store.currentView === 'templates' && <TemplatesView />}
          {store.currentView === 'template-fill' && store.selectedTemplateId && <TemplateFillView templateId={store.selectedTemplateId} />}
          {store.currentView === 'documents' && <DocumentsView />}
          {store.currentView === 'document-edit' && store.selectedDocumentId && <DocumentEditView documentId={store.selectedDocumentId} />}
          {store.currentView === 'search' && <SearchView />}
          {store.currentView === 'audit-log' && <AuditLogView />}
        </main>
      </div>
    </div>
    </TooltipProvider>
  )
}

/* ================================================================== */
/*  DASHBOARD VIEW                                                     */
/* ================================================================== */
function DashboardView() {
  const { toast } = useToast()
  const store = useValetStore()
  const { user } = useSession()
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetcher('/api/valet/dashboard')
      .then(d => { setData(d); setLoading(false) })
      .catch(() => { setData({ openCases: 0, pendingReview: 0, upcomingHearings: [], urgentDeadlines: [], highRiskCases: [], recentDocuments: [], recentExports: [], overdueTasks: [], totalDocuments: 0, lawyerName: user?.name }); setLoading(false); toast({ title: 'خطأ', description: 'فشل في تحميل لوحة التحكم', variant: 'destructive' }) })
  }, [toast, user?.name])

  if (loading) {
    return (
      <div className="space-y-6">
        <div><Skeleton className="h-8 w-48" /><Skeleton className="h-4 w-72 mt-2" /></div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)}</div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">{Array.from({ length: 2 }).map((_, i) => <Skeleton key={i} className="h-64 rounded-xl" />)}</div>
        <Skeleton className="h-48 rounded-xl" />
      </div>
    )
  }
  if (!data) return null

  const stats = [
    { label: 'القضايا المفتوحة', value: data.openCases, icon: Briefcase, color: 'text-brand-700', bg: 'bg-brand-50', border: 'border-brand-200' },
    { label: 'بانتظار المراجعة', value: data.pendingReview, icon: Clock, color: 'text-amber-700', bg: 'bg-amber-50', border: 'border-amber-200' },
    { label: 'الجلسات القادمة', value: data.upcomingHearings.length, icon: Calendar, color: 'text-accent-700', bg: 'bg-accent-50', border: 'border-accent-200' },
    { label: 'مهام عاجلة', value: data.urgentDeadlines.length, icon: AlertTriangle, color: 'text-emerald-700', bg: 'bg-emerald-50', border: 'border-emerald-200' },
  ]

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">لوحة التحكم</h1>
        <p className="text-muted-foreground text-sm mt-1">مرحباً بك، {data?.lawyerName || user?.name || 'محامي'} — إليك ملخص عملك اليوم</p>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map(s => (
          <Card key={s.label} className={`border ${s.border} hover:shadow-md transition-shadow`}>
            <CardContent className="p-4 flex items-center gap-4">
              <div className={`w-12 h-12 rounded-xl ${s.bg} flex items-center justify-center flex-shrink-0`}>
                <s.icon className={`w-6 h-6 ${s.color}`} />
              </div>
              <div>
                <p className="text-2xl font-extrabold text-ink-900">{s.value}</p>
                <p className="text-xs text-ink-500 font-medium">{s.label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Quick Actions */}
      <div className="flex gap-3 flex-wrap">
        <Button onClick={() => store.setCurrentView('case-new')} className="bg-brand-600 hover:bg-brand-700 text-white shadow-sm">
          <Plus className="w-4 h-4 ml-2" /> قضية جديدة
        </Button>
        <Button variant="outline" onClick={() => store.setCurrentView('templates')}>
          <FileText className="w-4 h-4 ml-2" /> إنشاء مستند من نموذج
        </Button>
        <Button variant="outline" onClick={async () => {
          try {
            const res = await fetch('/api/valet/documents', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'مستند جديد', content: '' }) })
            if (!res.ok) throw new Error()
            const doc = await res.json()
            store.selectDocument(doc.id); store.setCurrentView('document-edit')
          } catch { toast({ title: 'خطأ', description: 'فشل في إنشاء المستند', variant: 'destructive' }) }
        }}>
          <FileEdit className="w-4 h-4 ml-2" /> مستند فارغ
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* High Risk Cases */}
        <Card className="lg:col-span-2 border-rose-200">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-rose-500" />
              <CardTitle className="text-base">قضايا عالية الخطورة</CardTitle>
              <Badge variant="danger" className="text-xs">{data.highRiskCases.length}</Badge>
            </div>
          </CardHeader>
          <CardContent>
            {data.highRiskCases.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4 text-center">لا توجد قضايا عالية الخطورة حالياً</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto scrollbar-thin">
                {data.highRiskCases.map(c => (
                  <button key={c.id} onClick={() => { store.selectCase(c.id); store.setCurrentView('case-detail') }} className="w-full flex items-center gap-3 p-3 rounded-lg hover:bg-ink-50/50 transition-colors text-right">
                    <Badge className={riskColor(c.riskLevel)}>{c.riskLevel}</Badge>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{c.internalNumber} — {c.clientName}</p>
                      <p className="text-xs text-muted-foreground truncate">{c.subject || c.caseType}</p>
                    </div>
                    <span className={`text-xs ${statusColor(c.status)} px-2 py-0.5 rounded-full`}>{c.status}</span>
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Overdue Tasks */}
        <Card className="border-amber-200">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <Clock className="w-5 h-5 text-amber-500" />
              <CardTitle className="text-base">مهام متأخرة</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            {data.overdueTasks.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4 text-center">لا توجد مهام متأخرة</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto scrollbar-thin">
                {data.overdueTasks.map(t => (
                  <div key={t.id} className="flex items-center gap-2 p-2 rounded-lg bg-amber-50/50">
                    <XCircle className="w-4 h-4 text-amber-500 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{t.title}</p>
                      <p className="text-xs text-muted-foreground">{t.case?.internalNumber} — {formatDate(t.dueDate)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Documents */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Files className="w-5 h-5 text-brand-600" />
              <CardTitle className="text-base">أحدث المستندات</CardTitle>
            </div>
            <Button variant="ghost" size="sm" onClick={() => store.setCurrentView('documents')}>عرض الكل <ArrowLeft className="w-4 h-4 mr-1" /></Button>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-xs">العنوان</TableHead>
                <TableHead className="text-xs">القضية</TableHead>
                <TableHead className="text-xs">النوع</TableHead>
                <TableHead className="text-xs">الحالة</TableHead>
                <TableHead className="text-xs">التاريخ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.recentDocuments.map((d: any) => (
                <TableRow key={d.id} className="cursor-pointer hover:bg-ink-50/50 transition-colors" onClick={() => { store.selectDocument(d.id); store.setCurrentView('document-edit') }}>
                  <TableCell className="font-medium text-sm">{d.title}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{d.case?.internalNumber || <span className="text-ink-400">مستند مستقل</span>}</TableCell>
                  <TableCell className="text-sm">{d.template?.name || d.docType || '—'}</TableCell>
                  <TableCell><Badge className={`text-xs ${statusColor(d.status)}`}>{d.status}</Badge></TableCell>
                  <TableCell className="text-xs text-muted-foreground">{formatDate(d.updatedAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}

/* ================================================================== */
/*  CASES VIEW                                                         */
/* ================================================================== */
function CasesView() {
  const store = useValetStore()
  const { toast } = useToast()
  const [cases, setCases] = useState<ValetCase[]>([])
  const [loading, setLoading] = useState(true)
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [riskFilter, setRiskFilter] = useState('')
  const [searchQ, setSearchQ] = useState('')

  useEffect(() => {
    setLoading(true)
    const params = new URLSearchParams({ page: String(page), limit: '15' })
    if (statusFilter) params.set('status', statusFilter)
    if (typeFilter) params.set('caseType', typeFilter)
    if (riskFilter) params.set('riskLevel', riskFilter)
    if (searchQ) params.set('q', searchQ)
    fetcher(`/api/valet/cases?${params}`).then(d => { setCases(d.cases); setTotal(d.total); setLoading(false) }).catch(() => { toast({ title: 'خطأ', description: 'فشل في تحميل القضايا', variant: 'destructive' }); setLoading(false) })
  }, [page, statusFilter, typeFilter, riskFilter, searchQ, toast])

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold">القضايا</h1>
          <p className="text-sm text-muted-foreground">إدارة ومتابعة القضايا القانونية</p>
        </div>
        <Button onClick={() => store.setCurrentView('case-new')} className="bg-brand-600 hover:bg-brand-700 text-white shadow-sm"><Plus className="w-4 h-4 ml-2" /> قضية جديدة</Button>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-3">
          <div className="flex flex-wrap gap-3 items-center">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input placeholder="بحث بالرقم، الموكل، الموضوع..." value={searchQ} onChange={e => { setSearchQ(e.target.value); setPage(1) }} className="pr-9 h-9 text-sm border-ink-300 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20" />
            </div>
            <Select value={statusFilter} onValueChange={v => { setStatusFilter(v === '_all' ? '' : v); setPage(1) }}>
              <SelectTrigger className="w-40 h-9 text-sm"><SelectValue placeholder="الحالة" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="_all">كل الحالات</SelectItem>
                {CASE_STATUSES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={typeFilter} onValueChange={v => { setTypeFilter(v === '_all' ? '' : v); setPage(1) }}>
              <SelectTrigger className="w-40 h-9 text-sm"><SelectValue placeholder="النوع" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="_all">كل الأنواع</SelectItem>
                {CASE_TYPES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={riskFilter} onValueChange={v => { setRiskFilter(v === '_all' ? '' : v); setPage(1) }}>
              <SelectTrigger className="w-36 h-9 text-sm"><SelectValue placeholder="الخطورة" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="_all">الكل</SelectItem>
                {['منخفضة', 'متوسطة', 'عالية', 'عاجلة'].map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-xs">رقم الملف</TableHead>
                <TableHead className="text-xs">نوع القضية</TableHead>
                <TableHead className="text-xs">الموكل</TableHead>
                <TableHead className="text-xs hidden md:table-cell">المحكمة</TableHead>
                <TableHead className="text-xs">الحالة</TableHead>
                <TableHead className="text-xs">الخطورة</TableHead>
                <TableHead className="text-xs hidden lg:table-cell">الجلسة القادمة</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? Array.from({ length: 5 }).map((_, i) => <TableRow key={i}><TableCell><Skeleton className="h-4 w-24" /></TableCell><TableCell><Skeleton className="h-4 w-20" /></TableCell><TableCell><Skeleton className="h-4 w-28" /></TableCell><TableCell className="hidden md:table-cell"><Skeleton className="h-4 w-32" /></TableCell><TableCell><Skeleton className="h-4 w-16" /></TableCell><TableCell><Skeleton className="h-4 w-16" /></TableCell><TableCell className="hidden lg:table-cell"><Skeleton className="h-4 w-24" /></TableCell></TableRow>) : cases.map(c => (
                <TableRow key={c.id} className="cursor-pointer hover:bg-ink-50/50 transition-colors" onClick={() => { store.selectCase(c.id); store.setCurrentView('case-detail') }}>
                  <TableCell className="font-mono text-sm font-semibold text-brand-700">{c.internalNumber}</TableCell>
                  <TableCell className="text-sm">{c.caseType}</TableCell>
                  <TableCell className="text-sm font-medium">{c.clientName}</TableCell>
                  <TableCell className="text-sm text-muted-foreground hidden md:table-cell">{c.courtName || '—'}</TableCell>
                  <TableCell><Badge className={`text-xs ${statusColor(c.status)}`}>{c.status}</Badge></TableCell>
                  <TableCell><Badge className={`text-xs ${riskColor(c.riskLevel)}`}>{c.riskLevel}</Badge></TableCell>
                  <TableCell className="text-xs text-muted-foreground hidden lg:table-cell">{formatDate(c.nextHearingDate)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {total > 15 && (
            <div className="flex items-center justify-between p-3 border-t">
              <span className="text-xs text-muted-foreground">{total} قضية</span>
              <div className="flex gap-1">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(p => p - 1)}><ChevronRight className="w-4 h-4" /></Button>
                <span className="text-sm px-3 flex items-center">{page}</span>
                <Button variant="outline" size="sm" disabled={page * 15 >= total} onClick={() => setPage(p => p + 1)}><ChevronLeft className="w-4 h-4" /></Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

/* ================================================================== */
/*  CASE DETAIL VIEW                                                  */
/* ================================================================== */
function CaseDetailView({ caseId }: { caseId: string }) {
  const store = useValetStore()
  const { toast } = useToast()
  const [caseData, setCaseData] = useState<ValetCase | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => { fetcher(`/api/valet/cases/${caseId}`).then(d => { setCaseData(d); setLoading(false) }).catch(() => { setLoading(false); toast({ title: 'خطأ', variant: 'destructive' }) }) }, [caseId, toast])

  if (loading) return <div className="space-y-4"><Skeleton className="h-32 rounded-xl" /><Skeleton className="h-64 rounded-xl" /></div>
  if (!caseData) return null

  const infoItems = [
    { label: 'رقم الملف', value: caseData.internalNumber },
    { label: 'رقم الدعوى', value: caseData.courtCaseNumber },
    { label: 'نوع القضية', value: caseData.caseType },
    { label: 'المحكمة', value: caseData.courtName },
    { label: 'درجة المحكمة', value: caseData.courtLevel },
    { label: 'الإمارة', value: caseData.emirate },
    { label: 'القاضي', value: caseData.judgeName },
    { label: 'الموكل', value: caseData.clientName },
    { label: 'صفة الموكل', value: caseData.clientRole },
    { label: 'المحامي المسؤول', value: caseData.responsibleLawyer },
    { label: 'رقم الوكالة', value: caseData.poaNumber },
    { label: 'تاريخ الوكالة', value: formatDate(caseData.poaDate) },
    { label: 'قيمة المطالبة', value: caseData.claimAmount ? `${caseData.claimAmount.toLocaleString()} ${caseData.claimCurrency}` : null },
    { label: 'تاريخ الفتح', value: formatDate(caseData.openedAt) },
    { label: 'الجلسة القادمة', value: formatDate(caseData.nextHearingDate) },
    { label: 'المهلة القانونية', value: formatDate(caseData.legalDeadline) },
  ].filter(i => i.value)

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => store.setCurrentView('cases')}><ArrowRight className="w-5 h-5" /></Button>
        <div className="flex-1">
          <h1 className="text-xl font-bold">{caseData.internalNumber} — {caseData.clientName}</h1>
          <p className="text-sm text-muted-foreground">{caseData.subject || caseData.caseType}</p>
        </div>
        <Badge className={statusColor(caseData.status)}>{caseData.status}</Badge>
        <Badge className={riskColor(caseData.riskLevel)}>{caseData.riskLevel}</Badge>
      </div>

      <Tabs defaultValue="summary" dir="rtl">
        <TabsList className="flex-wrap h-auto gap-1 bg-ink-50">
          <TabsTrigger value="summary" className="text-xs">الملخص</TabsTrigger>
          <TabsTrigger value="parties" className="text-xs">الأطراف</TabsTrigger>
          <TabsTrigger value="documents" className="text-xs">المستندات</TabsTrigger>
          <TabsTrigger value="hearings" className="text-xs">الجلسات</TabsTrigger>
          <TabsTrigger value="tasks" className="text-xs">المهام</TabsTrigger>
          <TabsTrigger value="audit" className="text-xs">سجل التدقيق</TabsTrigger>
        </TabsList>

        <TabsContent value="summary">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mt-4">
            {infoItems.map(item => (
              <div key={item.label} className="flex flex-col p-3 rounded-lg bg-ink-50">
                <span className="text-xs text-muted-foreground">{item.label}</span>
                <span className="text-sm font-medium mt-0.5">{item.value}</span>
              </div>
            ))}
            {caseData.notes && (
              <div className="md:col-span-2 lg:col-span-3 p-3 rounded-lg bg-ink-50">
                <span className="text-xs text-muted-foreground">ملاحظات</span>
                <p className="text-sm mt-0.5 whitespace-pre-wrap">{caseData.notes}</p>
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="parties">
          <Card className="mt-4">
            <CardHeader><CardTitle className="text-base">أطراف القضية</CardTitle></CardHeader>
            <CardContent>
              <div className="space-y-3">
                {(caseData.parties || []).map(p => (
                  <div key={p.id} className="flex items-center gap-3 p-3 rounded-lg border">
                    <div className="w-10 h-10 rounded-full bg-brand-50 flex items-center justify-center"><Users className="w-5 h-5 text-brand-700" /></div>
                    <div className="flex-1">
                      <p className="text-sm font-semibold">{p.name}</p>
                      <p className="text-xs text-muted-foreground">{p.type || 'فرد'} {p.idNumber ? `— ${p.idNumber}` : ''} {p.contact ? `— ${p.contact}` : ''}</p>
                    </div>
                    <Badge className={roleColor(p.role)}>{p.role}</Badge>
                  </div>
                ))}
                {(!caseData.parties || caseData.parties.length === 0) && <p className="text-sm text-muted-foreground text-center py-6">لا توجد أطراف مسجلة</p>}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="documents">
          <div className="flex items-center justify-between mb-4">
            <CardTitle className="text-base">مستندات القضية</CardTitle>
            <Button size="sm" className="bg-brand-600 hover:bg-brand-700 text-white shadow-sm" onClick={() => {
              store.selectCase(caseId)
              store.setCurrentView('templates')
            }}>
              <Plus className="w-4 h-4 ml-1" /> إنشاء مستند من نموذج
            </Button>
          </div>
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-xs">العنوان</TableHead>
                    <TableHead className="text-xs">النوع</TableHead>
                    <TableHead className="text-xs">الحالة</TableHead>
                    <TableHead className="text-xs">الإصدار</TableHead>
                    <TableHead className="text-xs">التاريخ</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(caseData.documents || []).map((d: any) => (
                    <TableRow key={d.id} className="cursor-pointer hover:bg-ink-50/50 transition-colors" onClick={() => { store.selectDocument(d.id); store.setCurrentView('document-edit') }}>
                      <TableCell className="text-sm font-medium">{d.title}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{d.template?.name || d.docType}</TableCell>
                      <TableCell><Badge className={`text-xs ${statusColor(d.status)}`}>{d.status}</Badge></TableCell>
                      <TableCell className="text-sm text-muted-foreground">v{d.currentVersion}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{formatDate(d.updatedAt)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="hearings">
          <Card className="mt-4">
            <CardHeader><CardTitle className="text-base">الجلسات</CardTitle></CardHeader>
            <CardContent>
              <div className="space-y-2">
                {(caseData.hearings || []).map((h: any) => (
                  <div key={h.id} className="flex items-center gap-3 p-3 rounded-lg border">
                    <Calendar className="w-5 h-5 text-brand-600" />
                    <div className="flex-1">
                      <p className="text-sm font-medium">{formatDate(h.date)} {h.time ? `— ${h.time}` : ''}</p>
                      <p className="text-xs text-muted-foreground">{h.location || ''} {h.judgeName ? `— ${h.judgeName}` : ''}</p>
                    </div>
                    <Badge className={statusColor(h.status)}>{h.status}</Badge>
                  </div>
                ))}
                {(!caseData.hearings || caseData.hearings.length === 0) && <p className="text-sm text-muted-foreground text-center py-6">لا توجد جلسات مسجلة</p>}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="tasks">
          <Card className="mt-4">
            <CardHeader><CardTitle className="text-base">المهام</CardTitle></CardHeader>
            <CardContent>
              <div className="space-y-2">
                {(caseData.tasks || []).map((t: any) => (
                  <div key={t.id} className={`flex items-center gap-3 p-3 rounded-lg border ${t.completed ? 'opacity-50' : ''}`}>
                    <CircleDot className={`w-5 h-5 ${t.completed ? 'text-emerald-500' : 'text-amber-500'}`} />
                    <div className="flex-1">
                      <p className={`text-sm font-medium ${t.completed ? 'line-through' : ''}`}>{t.title}</p>
                      <p className="text-xs text-muted-foreground">{t.description || ''} — {formatDate(t.dueDate)}</p>
                    </div>
                    <Badge className={riskColor(t.priority)}>{t.priority}</Badge>
                  </div>
                ))}
                {(!caseData.tasks || caseData.tasks.length === 0) && <p className="text-sm text-muted-foreground text-center py-6">لا توجد مهام مسجلة</p>}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="audit">
          <AuditForCase caseId={caseId} />
        </TabsContent>
      </Tabs>
    </div>
  )
}

function AuditForCase({ caseId }: { caseId: string }) {
  const [logs, setLogs] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  useEffect(() => { fetcher(`/api/valet/audit?caseId=${caseId}&limit=50`).then(d => { setLogs(d.logs); setLoading(false) }).catch(() => setLoading(false)) }, [caseId])
  if (loading) return <div className="p-6"><Skeleton className="h-8 w-full mb-2" /><Skeleton className="h-8 w-full mb-2" /><Skeleton className="h-8 w-full" /></div>
  return (
    <div className="space-y-2 mt-2">
      {logs.length === 0 ? <p className="text-sm text-muted-foreground text-center py-6">لا يوجد سجل تدقيق لهذه القضية</p> : logs.map(l => (
        <div key={l.id} className="flex items-start gap-3 p-3 rounded-lg bg-ink-50 text-sm">
          <div className="w-2 h-2 rounded-full bg-brand-600 mt-2 flex-shrink-0" />
          <div className="flex-1">
            <p><span className="font-semibold">{l.userName || 'نظام'}</span> — {l.action}</p>
            <p className="text-xs text-muted-foreground">{formatDateTime(l.createdAt)}</p>
          </div>
        </div>
      ))}
    </div>
  )
}

/* ================================================================== */
/*  CASE NEW VIEW                                                     */
/* ================================================================== */
function CaseNewView() {
  const store = useValetStore()
  const { toast } = useToast()
  const [step, setStep] = useState(1)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    internalNumber: '', courtCaseNumber: '', caseType: 'حقوقية', courtName: '', emirate: '',
    clientName: '', clientRole: '', clientContact: '',
    opponents: '', responsibleLawyer: '', poaNumber: '',
    subject: '', claimAmount: '', riskLevel: 'منخفضة', notes: '',
  })
  const [parties, setParties] = useState<{ name: string; role: string; type: string; idNumber: string; contact: string }[]>([
    { name: '', role: 'موكل', type: 'فرد', idNumber: '', contact: '' }
  ])

  const updateForm = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }))
  const addParty = () => setParties(p => [...p, { name: '', role: 'خصم', type: 'فرد', idNumber: '', contact: '' }])
  const updateParty = (i: number, k: string, v: string) => setParties(p => p.map((x, j) => j === i ? { ...x, [k]: v } : x))
  const removeParty = (i: number) => setParties(p => p.length > 1 ? p.filter((_, j) => j !== i) : p)

  const handleSave = async () => {
    setSaving(true)
    try {
      await fetch('/api/valet/cases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          claimAmount: form.claimAmount ? parseFloat(form.claimAmount) : null,
          parties: parties.filter(p => p.name.trim()),
        }),
      })
      toast({ title: 'تم بنجاح', description: 'تم إنشاء القضية بنجاح' })
      store.setCurrentView('cases')
    } catch {
      toast({ title: 'خطأ', description: 'فشل في إنشاء القضية', variant: 'destructive' })
    }
    setSaving(false)
  }

  const steps = [
    { n: 1, label: 'المعلومات الأساسية' },
    { n: 2, label: 'الأطراف' },
    { n: 3, label: 'التفاصيل' },
    { n: 4, label: 'مراجعة وحفظ' },
  ]

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => store.setCurrentView('cases')}><ArrowRight className="w-5 h-5" /></Button>
        <h1 className="text-xl font-bold">قضية جديدة</h1>
      </div>

      {/* Steps indicator */}
      <div className="flex items-center gap-2">
        {steps.map((s, i) => (
          <div key={s.n} className="flex items-center gap-2">
            <button onClick={() => setStep(s.n)} className={`w-8 h-8 rounded-full text-sm font-bold flex items-center justify-center transition-colors ${step >= s.n ? 'bg-brand-600 text-white' : 'bg-ink-100 text-ink-500'}`}>{s.n}</button>
            <span className={`text-xs hidden sm:inline ${step >= s.n ? 'text-foreground font-medium' : 'text-muted-foreground'}`}>{s.label}</span>
            {i < steps.length - 1 && <div className={`w-8 h-0.5 ${step > s.n ? 'bg-brand-600' : 'bg-ink-200'}`} />}
          </div>
        ))}
      </div>

      <Card>
        <CardContent className="p-6">
          {step === 1 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div><Label>رقم الملف الداخلي *</Label><Input value={form.internalNumber} onChange={e => updateForm('internalNumber', e.target.value)} className="mt-1" placeholder="مثال: 2024-001" /></div>
              <div><Label>رقم الدعوى</Label><Input value={form.courtCaseNumber} onChange={e => updateForm('courtCaseNumber', e.target.value)} className="mt-1" placeholder="رقم الدعوى لدى المحكمة" /></div>
              <div><Label>نوع القضية</Label><Select value={form.caseType} onValueChange={v => updateForm('caseType', v)}><SelectTrigger className="mt-1"><SelectValue /></SelectTrigger><SelectContent>{CASE_TYPES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select></div>
              <div><Label>المحكمة</Label><Input value={form.courtName} onChange={e => updateForm('courtName', e.target.value)} className="mt-1" placeholder="اسم المحكمة" /></div>
              <div><Label>الإمارة</Label><Input value={form.emirate} onChange={e => updateForm('emirate', e.target.value)} className="mt-1" placeholder="الإمارة" /></div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              {parties.map((p, i) => (
                <div key={i} className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end p-3 rounded-lg border">
                  <div className="md:col-span-2"><Label>الاسم *</Label><Input value={p.name} onChange={e => updateParty(i, 'name', e.target.value)} className="mt-1" /></div>
                  <div><Label>الصفة</Label><Select value={p.role} onValueChange={v => updateParty(i, 'role', v)}><SelectTrigger className="mt-1"><SelectValue /></SelectTrigger><SelectContent>{['موكل', 'خصم', 'شاهد', 'طرف ثالث'].map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent></Select></div>
                  <div><Label>النوع</Label><Select value={p.type} onValueChange={v => updateParty(i, 'type', v)}><SelectTrigger className="mt-1"><SelectValue /></SelectTrigger><SelectContent>{['فرد', 'شركة', 'جهة حكومية'].map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select></div>
                  <div className="flex gap-1"><Button variant="ghost" size="icon" className="text-destructive" onClick={() => removeParty(i)} disabled={parties.length <= 1}><Trash2 className="w-4 h-4" /></Button></div>
                </div>
              ))}
              <Button variant="outline" onClick={addParty}><Plus className="w-4 h-4 ml-2" /> إضافة طرف</Button>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div><Label>موضوع القضية</Label><Textarea value={form.subject} onChange={e => updateForm('subject', e.target.value)} className="mt-1" rows={3} placeholder="ملخص موضوع القضية" /></div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div><Label>قيمة المطالبة</Label><Input type="number" value={form.claimAmount} onChange={e => updateForm('claimAmount', e.target.value)} className="mt-1" placeholder="0.00" /></div>
                <div><Label>درجة الخطورة</Label><Select value={form.riskLevel} onValueChange={v => updateForm('riskLevel', v)}><SelectTrigger className="mt-1"><SelectValue /></SelectTrigger><SelectContent>{['منخفضة', 'متوسطة', 'عالية', 'عاجلة'].map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent></Select></div>
                <div><Label>المحامي المسؤول</Label><Input value={form.responsibleLawyer} onChange={e => updateForm('responsibleLawyer', e.target.value)} className="mt-1" /></div>
                <div><Label>رقم الوكالة</Label><Input value={form.poaNumber} onChange={e => updateForm('poaNumber', e.target.value)} className="mt-1" /></div>
              </div>
              <div><Label>ملاحظات</Label><Textarea value={form.notes} onChange={e => updateForm('notes', e.target.value)} className="mt-1" rows={2} /></div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <h3 className="font-semibold text-lg">مراجعة القضية قبل الحفظ</h3>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="p-3 rounded-lg bg-ink-50"><span className="text-muted-foreground text-xs">رقم الملف</span><p className="font-medium mt-1">{form.internalNumber || '—'}</p></div>
                <div className="p-3 rounded-lg bg-ink-50"><span className="text-muted-foreground text-xs">النوع</span><p className="font-medium mt-1">{form.caseType}</p></div>
                <div className="p-3 rounded-lg bg-ink-50"><span className="text-muted-foreground text-xs">المحكمة</span><p className="font-medium mt-1">{form.courtName || '—'}</p></div>
                <div className="p-3 rounded-lg bg-ink-50"><span className="text-muted-foreground text-xs">الخطورة</span><p className="font-medium mt-1">{form.riskLevel}</p></div>
              </div>
              <div className="p-3 rounded-lg bg-ink-50"><span className="text-muted-foreground text-xs">الأطراف ({parties.length})</span>
                <div className="mt-2 space-y-1">{parties.filter(p => p.name).map((p, i) => <p key={i} className="text-sm"><Badge className={roleColor(p.role)}>{p.role}</Badge> {p.name}</p>)}</div>
              </div>
              {form.subject && <div className="p-3 rounded-lg bg-ink-50"><span className="text-muted-foreground text-xs">الموضوع</span><p className="text-sm mt-1">{form.subject}</p></div>}
            </div>
          )}

          <div className="flex justify-between mt-6 pt-4 border-t">
            {step > 1 ? <Button variant="outline" onClick={() => setStep(s => s - 1)}>السابق</Button> : <div />}
            {step < 4 ? (
              <Button onClick={() => setStep(s => s + 1)} className="bg-brand-600 hover:bg-brand-700 text-white shadow-sm">التالي <ChevronLeft className="w-4 h-4 mr-1" /></Button>
            ) : (
              <Button onClick={handleSave} disabled={saving || !form.internalNumber} className="bg-brand-600 hover:bg-brand-700 text-white shadow-sm">
                {saving ? 'جاري الحفظ...' : 'حفظ القضية'} <CheckCircle className="w-4 h-4 mr-1" />
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

/* ================================================================== */
/*  TEMPLATES VIEW                                                    */
/* ================================================================== */
function TemplatesView() {
  const store = useValetStore()
  const { toast } = useToast()
  const [templates, setTemplates] = useState<LegalTemplate[]>([])
  const [loading, setLoading] = useState(true)
  const [activeCategory, setActiveCategory] = useState('الكل')
  const [seeding, setSeeding] = useState(false)

  useEffect(() => {
    setLoading(true)
    const params = activeCategory !== 'الكل' ? `?category=${encodeURIComponent(activeCategory)}` : ''
    fetcher(`/api/valet/templates${params}`).then(d => { setTemplates(d); setLoading(false) }).catch(() => { toast({ title: 'خطأ', variant: 'destructive' }); setLoading(false) })
  }, [activeCategory, toast])

  const handleSeed = async () => {
    setSeeding(true)
    try {
      const res = await fetch('/api/valet/seed', { method: 'POST' })
      if (!res.ok) throw new Error()
      const d = await res.json()
      toast({ title: 'تم', description: `تم إنشاء ${d.count} نموذج بنجاح` })
      // Refresh templates
      fetcher('/api/valet/templates').then(setTemplates).catch(() => {})
    } catch {
      toast({ title: 'خطأ', description: 'فشل في إنشاء النماذج', variant: 'destructive' })
    }
    setSeeding(false)
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">النماذج القانونية</h1>
        <p className="text-sm text-muted-foreground">اختر نموذجاً لإنشاء مستند قانوني</p>
      </div>

      {/* Context banner when coming from a case */}
      {store.selectedCaseId && (
        <Alert className="border-brand-200 bg-brand-50">
          <Briefcase className="w-4 h-4 text-brand-600" />
          <AlertTitle className="text-brand-800">إنشاء مستند لقضية محددة</AlertTitle>
          <AlertDescription className="text-brand-700 text-sm">
            سيتم ربط المستند بالقضية المحددة تلقائياً عند الحفظ.
            <Button variant="ghost" size="sm" className="mr-2 text-brand-700 hover:text-brand-900" onClick={() => store.selectCase(null)}>
              <X className="w-3 h-3 ml-1" /> إلغاء الارتباط
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {/* Category Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-thin">
        {CATEGORIES.map(c => (
          <Button key={c} variant={activeCategory === c ? 'default' : 'outline'} size="sm" className={`text-xs whitespace-nowrap ${activeCategory === c ? 'bg-brand-600 hover:bg-brand-700 text-white shadow-sm' : ''}`} onClick={() => setActiveCategory(c)}>{c}</Button>
        ))}
      </div>

      {/* Template Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-40 rounded-xl" />)}</div>
      ) : templates.length === 0 ? (
        <Card className="border-dashed border-2 border-ink-200 bg-ink-50/30">
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <div className="w-16 h-16 rounded-full bg-brand-50 flex items-center justify-center mb-4">
              <FileText className="w-8 h-8 text-brand-400" />
            </div>
            <h3 className="text-lg font-bold text-ink-700 mb-2">لا توجد نماذج قانونية</h3>
            <p className="text-sm text-ink-500 mb-4 max-w-md">لم يتم إضافة أي نماذج بعد. يمكنك إنشاء النماذج الافتراضية للبدء.</p>
            <Button onClick={handleSeed} disabled={seeding} className="bg-brand-600 hover:bg-brand-700 text-white shadow-sm">
              {seeding ? 'جاري الإنشاء...' : <><Plus className="w-4 h-4 ml-2" /> إنشاء النماذج الافتراضية</>}
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {templates.map(t => (
            <Card key={t.id} className="hover:shadow-md transition-all cursor-pointer group border hover:border-brand-300" onClick={() => { store.selectTemplate(t.id); store.setCurrentView('template-fill') }}>
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between">
                  <div className="flex-1 min-w-0">
                    <CardTitle className="text-sm font-bold group-hover:text-brand-700 transition-colors">{t.name}</CardTitle>
                    <p className="text-xs mt-1 line-clamp-2 text-muted-foreground">{t.description || t.category}</p>
                  </div>
                  <Badge className={`text-xs mr-2 flex-shrink-0 ${riskColor(t.riskLevel)}`}>{t.riskLevel}</Badge>
                </div>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1"><Tag className="w-3 h-3" />{t.category}</span>
                    <span className="flex items-center gap-1"><Copy className="w-3 h-3" />{t._count?.fields || 0} حقل</span>
                  </div>
                  <span className="text-xs text-muted-foreground">{t.usageCount} استخدام</span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}

/* ================================================================== */
/*  TEMPLATE FILL VIEW                                                */
/* ================================================================== */
function TemplateFillView({ templateId }: { templateId: string }) {
  const store = useValetStore()
  const { toast } = useToast()
  const [template, setTemplate] = useState<LegalTemplate | null>(null)
  const [loading, setLoading] = useState(true)
  const [values, setValues] = useState<Record<string, string | string[]>>({})
  const [cases, setCases] = useState<ValetCase[]>([])
  const [selectedCaseId, setSelectedCaseId] = useState(store.selectedCaseId || '')
  const [saving, setSaving] = useState(false)
  const [autoSaveStatus, setAutoSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [hasDraft, setHasDraft] = useState(false)
  const autoSaveTimer = useRef<ReturnType<typeof setInterval> | null>(null)
  const initialLoadDone = useRef(false)
  const [showUnsavedDialog, setShowUnsavedDialog] = useState(false)
  const pendingAction = useRef<(() => void) | null>(null)
  const valuesRef = useRef(values)
  valuesRef.current = values

  useEffect(() => {
    // Fetch template first — this is critical. Cases are optional.
    fetcher(`/api/valet/templates/${templateId}`)
      .then((t: LegalTemplate) => {
        setTemplate(t)
        const init: Record<string, string | string[]> = {}
        t.fields?.forEach((f: TemplateField) => {
          if (f.fieldType === 'evidence_list') init[f.id] = ['']
          else if (f.fieldType === 'boolean') init[f.id] = 'false'
          else init[f.id] = f.defaultValue || ''
        })

        // Check for auto-saved draft first
        const draftKey = `valet-draft-${templateId}`
        const saved = localStorage.getItem(draftKey)
        if (saved) {
          try {
            const parsed = JSON.parse(saved)
            if (parsed.values && Object.keys(parsed.values).length > 0) {
              // Merge: saved values override defaults
              for (const [k, v] of Object.entries(parsed.values)) {
                if (v !== null && v !== undefined && v !== '') init[k] = v as string | string[]
              }
              setHasDraft(true)
              toast({ title: 'تم استعادة مسودة', description: 'تم العثور على بيانات محفوظة مسبقاً' })
            }
          } catch { /* ignore corrupt draft */ }
        }

        setValues(init)
        initialLoadDone.current = true
        setLoading(false)
      })
      .catch(() => { setLoading(false); toast({ title: 'خطأ', description: 'فشل في تحميل النموذج', variant: 'destructive' }) })

    // Fetch cases in background — don't block the form
    fetcher('/api/valet/cases?limit=100')
      .then((c: { cases: ValetCase[] }) => setCases(c.cases || []))
      .catch(() => { /* cases are optional */ })
  }, [templateId, toast])

  // Auto-populate fields when a case is selected
  useEffect(() => {
    if (!selectedCaseId || !template || !initialLoadDone.current) return
    const c = cases.find(x => x.id === selectedCaseId)
    if (!c) return

    setValues(prev => {
      const next = { ...prev }
      let changed = false
      template.fields?.forEach(field => {
        const currentVal = next[field.id]
        // Only populate if field is currently empty
        const isEmpty = !currentVal || (typeof currentVal === 'string' && !currentVal.trim()) ||
          (Array.isArray(currentVal) && currentVal.every(x => !x.trim()))
        if (!isEmpty) return

        // Check by label first (Arabic label matching)
        const caseFieldKey = FIELD_AUTO_MAP[field.label]
        if (caseFieldKey) {
          const val = c[caseFieldKey as keyof ValetCase]
          if (val != null && String(val).trim()) {
            next[field.id] = String(val)
            changed = true
          }
        }
        // Check by labelEn fallback
        if (!changed && field.labelEn) {
          const caseFieldKey2 = CASE_FIELD_MAP[field.labelEn]
          if (caseFieldKey2) {
            const val = c[caseFieldKey2]
            if (val != null && String(val).trim()) {
              next[field.id] = String(val)
              changed = true
            }
          }
        }
      })
      return changed ? next : prev
    })
  }, [selectedCaseId, template, cases])

  // Auto-save to localStorage every 5 seconds
  useEffect(() => {
    if (!templateId || !initialLoadDone.current) return
    autoSaveTimer.current = setInterval(() => {
      const v = valuesRef.current
      // Only save if there are actual values
      const hasValues = Object.values(v).some(val =>
        val !== '' && val !== 'false' && !(Array.isArray(val) && val.every(x => !x.trim()))
      )
      if (!hasValues) return

      setAutoSaveStatus('saving')
      try {
        localStorage.setItem(`valet-draft-${templateId}`, JSON.stringify({
          values: v,
          caseId: selectedCaseId,
          savedAt: new Date().toISOString(),
        }))
        setTimeout(() => setAutoSaveStatus('saved'), 300)
        setTimeout(() => setAutoSaveStatus('idle'), 3000)
      } catch {
        setAutoSaveStatus('idle')
      }
    }, 5000)

    return () => {
      if (autoSaveTimer.current) clearInterval(autoSaveTimer.current)
    }
  }, [templateId, selectedCaseId])

  // Browser back/away warning
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      const v = valuesRef.current
      const hasValues = Object.values(v).some(val =>
        val !== '' && val !== 'false' && !(Array.isArray(val) && val.every(x => !x.trim()))
      )
      if (hasValues) e.preventDefault()
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [])

  const navigateAway = useCallback((action: () => void) => {
    const v = valuesRef.current
    const hasValues = Object.values(v).some(val =>
      val !== '' && val !== 'false' && !(Array.isArray(val) && val.every(x => !x.trim()))
    )
    if (hasValues) {
      pendingAction.current = action
      setShowUnsavedDialog(true)
    } else {
      action()
    }
  }, [])

  const clearDraft = () => {
    localStorage.removeItem(`valet-draft-${templateId}`)
    setHasDraft(false)
    toast({ title: 'تم حذف المسودة' })
  }

  const updateVal = (fieldId: string, val: string | string[]) => setValues(v => ({ ...v, [fieldId]: val }))

  const getPreview = () => {
    if (!template) return ''
    let text = ''
    if (template.headerTemplate) text += template.headerTemplate + '\n\n'
    text += template.bodyTemplate
    if (template.footerTemplate) text += '\n\n' + template.footerTemplate
    for (const [key, val] of Object.entries(values)) {
      const field = template.fields?.find(f => f.id === key)
      const fieldName = field?.labelEn || field?.label || key
      const value = Array.isArray(val) ? val.filter(Boolean).join('\n') : String(val || '')
      text = text.replaceAll(`{{${fieldName}}}`, value)
      text = text.replaceAll(`{{${key}}}`, value)
    }
    return text
  }

  const getProgress = () => {
    if (!template?.fields) return 0
    const required = template.fields.filter(f => f.isRequired)
    if (required.length === 0) return 100
    const filled = required.filter(f => {
      const v = values[f.id]
      if (Array.isArray(v)) return v.some(x => x.trim())
      return !!v && String(v).trim() !== ''
    })
    return Math.round((filled.length / required.length) * 100)
  }

  const getParties = () => {
    const c = cases.find(x => x.id === selectedCaseId)
    return c?.parties || []
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      const fieldValues: Record<string, string> = {}
      for (const [k, v] of Object.entries(values)) {
        fieldValues[k] = Array.isArray(v) ? v.join('\n') : String(v || '')
      }
      // Use selectedCaseId from store (set by case detail view) or local selection
      const effectiveCaseId = store.selectedCaseId || selectedCaseId || null
      const res = await fetch('/api/valet/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ templateId, caseId: effectiveCaseId, fieldValues, title: `مستند: ${template?.name || ''}` }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        // Show specific validation errors if present
        if (err.validationErrors && Array.isArray(err.validationErrors)) {
          throw new Error(err.validationErrors.join('، '))
        }
        throw new Error(err.error || 'فشل في إنشاء المستند')
      }
      // Clear draft on successful save
      localStorage.removeItem(`valet-draft-${templateId}`)
      setHasDraft(false)
      // Clear case selection in store
      store.selectCase(null)
      toast({ title: 'تم بنجاح', description: 'تم إنشاء المستند بنجاح' })
      store.setCurrentView('documents')
    } catch (e: any) {
      toast({ title: 'خطأ', description: e.message || 'فشل في إنشاء المستند', variant: 'destructive' })
    }
    setSaving(false)
  }

  if (loading) return <div className="space-y-4"><Skeleton className="h-20 rounded-xl" /><Skeleton className="h-96 rounded-xl" /></div>
  if (!template) return null

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => navigateAway(() => {
          store.selectCase(null)
          store.setCurrentView('templates')
        })}><ArrowRight className="w-5 h-5" /></Button>
        <div className="flex-1">
          <h1 className="text-xl font-bold">{template.name}</h1>
          <p className="text-sm text-muted-foreground">{template.description}</p>
        </div>
        <div className="flex items-center gap-2">
          {hasDraft && (
            <Button variant="ghost" size="sm" className="text-xs text-muted-foreground" onClick={clearDraft}>
              <Trash2 className="w-3 h-3 ml-1" /> حذف المسودة
            </Button>
          )}
          <span className={`text-xs px-2 py-0.5 rounded-full transition-colors ${
            autoSaveStatus === 'saving' ? 'bg-amber-100 text-amber-700' :
            autoSaveStatus === 'saved' ? 'bg-emerald-100 text-emerald-700' :
            'text-muted-foreground'
          }`}>
            {autoSaveStatus === 'saving' && <><Save className="w-3 h-3 inline ml-1" /> جاري الحفظ...</>}
            {autoSaveStatus === 'saved' && 'تم الحفظ تلقائياً'}
          </span>
          <Badge className={riskColor(template.riskLevel)}>{template.riskLevel}</Badge>
        </div>
      </div>

      {template.riskLevel === 'عالية' && template.disclaimer && (
        <Alert className="border-rose-200 bg-rose-50">
          <AlertTriangle className="w-4 h-4 text-rose-500" />
          <AlertTitle className="text-rose-700">تحذير: نموذج عالي الخطورة</AlertTitle>
          <AlertDescription className="text-rose-600 text-sm">{template.disclaimer}</AlertDescription>
        </Alert>
      )}

      {/* Auto-save notification */}
      {hasDraft && (
        <Alert className="border-blue-200 bg-blue-50">
          <Save className="w-4 h-4 text-blue-500" />
          <AlertTitle className="text-blue-700">بيانات محفوظة تلقائياً</AlertTitle>
          <AlertDescription className="text-blue-600 text-sm">تم استعادة آخر بيانات أدخلتها. سيتم الحفظ التلقائي كل ٥ ثوانٍ.</AlertDescription>
        </Alert>
      )}

      {/* Case selector */}
      <div className="max-w-md">
        <div className="flex items-center gap-2">
          <Label>القضية المرتبطة</Label>
          {(!selectedCaseId && !store.selectedCaseId) && (
            <span className="text-xs px-1.5 py-0.5 rounded bg-amber-100 text-amber-700" title="يُنصح بربط المستند بقضية">
              <AlertCircle className="w-3 h-3 inline" /> اختياري
            </span>
          )}
        </div>
        <Select value={selectedCaseId} onValueChange={setSelectedCaseId}>
          <SelectTrigger className="mt-1"><SelectValue placeholder="اختر القضية" /></SelectTrigger>
          <SelectContent>
            {cases.map(c => <SelectItem key={c.id} value={c.id}>{c.internalNumber} — {c.clientName}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <div className="text-sm">التقدم: <span className="font-bold text-brand-600">{getProgress()}%</span></div>
      <Progress value={getProgress()} className="h-2 [&>[data-slot=progress-indicator]]:bg-gradient-to-l [&>[data-slot=progress-indicator]]:from-brand-500 [&>[data-slot=progress-indicator]]:to-accent-500" />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Form */}
        <Card>
          <CardHeader><CardTitle className="text-base">ملء البيانات</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            {template.fields?.map(field => {
              const val = values[field.id] || (field.fieldType === 'evidence_list' ? [''] : field.defaultValue || '')
              if (field.fieldType === 'text' || field.fieldType === 'court' || field.fieldType === 'lawyer') {
                return <div key={field.id}><Label>{field.label} {field.isRequired && <span className="text-destructive">*</span>}</Label><Input value={String(val)} onChange={e => updateVal(field.id, e.target.value)} className="mt-1" placeholder={field.placeholder || ''} /></div>
              }
              if (field.fieldType === 'textarea') {
                return <div key={field.id}><Label>{field.label} {field.isRequired && <span className="text-destructive">*</span>}</Label><Textarea value={String(val)} onChange={e => updateVal(field.id, e.target.value)} className="mt-1" rows={4} placeholder={field.placeholder || ''} /></div>
              }
              if (field.fieldType === 'number') {
                return <div key={field.id}><Label>{field.label} {field.isRequired && <span className="text-destructive">*</span>}</Label><Input type="number" value={String(val)} onChange={e => updateVal(field.id, e.target.value)} className="mt-1" placeholder={field.placeholder || ''} /></div>
              }
              if (field.fieldType === 'currency') {
                return <div key={field.id}><Label>{field.label} {field.isRequired && <span className="text-destructive">*</span>}</Label><div className="relative mt-1"><Input type="number" value={String(val)} onChange={e => updateVal(field.id, e.target.value)} className="pl-16" placeholder="0.00" /><span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">درهم</span></div></div>
              }
              if (field.fieldType === 'date') {
                return <div key={field.id}><Label>{field.label} {field.isRequired && <span className="text-destructive">*</span>}</Label><Input type="date" value={String(val)} onChange={e => updateVal(field.id, e.target.value)} className="mt-1" /></div>
              }
              if (field.fieldType === 'select') {
                const opts = field.options ? JSON.parse(field.options) : []
                return <div key={field.id}><Label>{field.label} {field.isRequired && <span className="text-destructive">*</span>}</Label><Select value={String(val)} onValueChange={v => updateVal(field.id, v)}><SelectTrigger className="mt-1"><SelectValue placeholder={field.placeholder || 'اختر...'} /></SelectTrigger><SelectContent>{opts.map((o: string) => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent></Select></div>
              }
              if (field.fieldType === 'boolean') {
                return <div key={field.id} className="flex items-center justify-between p-3 rounded-lg border"><Label className="mb-0">{field.label}</Label><Switch checked={String(val) === 'true'} onCheckedChange={v => updateVal(field.id, String(v))} /></div>
              }
              if (field.fieldType === 'party') {
                const partyList = getParties()
                return <div key={field.id}><Label>{field.label} {field.isRequired && <span className="text-destructive">*</span>}</Label>
                  {!selectedCaseId ? <p className="text-xs text-ink-400 mt-1">اختر قضية لعرض أطرافها تلقائياً</p> : (
                    <Select value={String(val)} onValueChange={v => updateVal(field.id, v)}><SelectTrigger className="mt-1"><SelectValue placeholder={field.placeholder || 'اختر طرف'} /></SelectTrigger><SelectContent>{partyList.map(p => <SelectItem key={p.id} value={p.name}>{p.name} ({p.role})</SelectItem>)}</SelectContent></Select>
                  )}
                </div>
              }
              if (field.fieldType === 'evidence_list') {
                const list = Array.isArray(val) ? val : ['']
                return (
                  <div key={field.id}>
                    <Label>{field.label} {field.isRequired && <span className="text-destructive">*</span>}</Label>
                    <div className="space-y-2 mt-1">
                      {list.map((item, idx) => (
                        <div key={idx} className="flex gap-2">
                          <Input value={item} onChange={e => { const n = [...list]; n[idx] = e.target.value; updateVal(field.id, n) }} placeholder={`بينة ${idx + 1}`} />
                          {list.length > 1 && <Button variant="ghost" size="icon" onClick={() => { const n = list.filter((_, i) => i !== idx); updateVal(field.id, n.length ? n : ['']) }}><Trash2 className="w-4 h-4 text-destructive" /></Button>}
                        </div>
                      ))}
                      <Button variant="outline" size="sm" onClick={() => updateVal(field.id, [...list, ''])}><Plus className="w-3 h-3 ml-1" /> إضافة بيان</Button>
                    </div>
                  </div>
                )
              }
              return null
            })}
          </CardContent>
        </Card>

        {/* Preview */}
        <Card className="lg:sticky lg:top-4 self-start">
          <CardHeader><CardTitle className="text-base">معاينة المستند</CardTitle></CardHeader>
          <CardContent>
            <div className="bg-ink-50 rounded-lg p-4 max-h-[60vh] overflow-y-auto scrollbar-thin">
              <pre className="text-sm whitespace-pre-wrap font-[family-name:var(--font-arabic)] leading-relaxed" dir="rtl">{getPreview()}</pre>
            </div>
            <div className="mt-3 p-2 rounded bg-amber-50 border border-amber-200">
              <p className="text-xs text-amber-700 text-center">⚠️ مسودة للمراجعة القانونية – لا تصلح للتقديم قبل اعتماد المحامي</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex justify-end gap-3">
        <Button variant="outline" onClick={() => navigateAway(() => {
          store.selectCase(null)
          store.setCurrentView('templates')
        })}>إلغاء</Button>
        <Button onClick={handleSave} disabled={saving} className="bg-brand-600 hover:bg-brand-700 text-white shadow-sm">
          {saving ? 'جاري الحفظ...' : 'حفظ كمستند'} <CheckCircle className="w-4 h-4 mr-1" />
        </Button>
      </div>

      {/* Unsaved changes dialog */}
      <Dialog open={showUnsavedDialog} onOpenChange={(open) => {
        if (!open) setShowUnsavedDialog(false)
      }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>بيانات غير محفوظة</DialogTitle>
            <DialogDescription>لديك بيانات لم يتم حفظها. هل تريد المغادرة دون حفظ؟</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowUnsavedDialog(false)}>العودة للنموذج</Button>
            <Button variant="destructive" onClick={() => {
              setShowUnsavedDialog(false)
              if (pendingAction.current) pendingAction.current()
              pendingAction.current = null
            }}>مغادرة دون حفظ</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

/* ================================================================== */
/*  DOCUMENTS VIEW                                                    */
/* ================================================================== */
function DocumentsView() {
  const store = useValetStore()
  const { toast } = useToast()
  const [docs, setDocs] = useState<ValetDocument[]>([])
  const [loading, setLoading] = useState(true)
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState('')
  const [riskFilter, setRiskFilter] = useState('')
  const [reqChangesId, setReqChangesId] = useState<string | null>(null)
  const [changesComment, setChangesComment] = useState('')
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null)
  const [printLoading, setPrintLoading] = useState(false)
  const [pdfLoading, setPdfLoading] = useState(false)

  const loadDocs = useCallback(async () => {
    setLoading(true)
    const params = new URLSearchParams({ page: String(page), limit: '15' })
    if (statusFilter) params.set('status', statusFilter)
    if (riskFilter) params.set('riskLevel', riskFilter)
    try {
      const d = await fetcher(`/api/valet/documents?${params}`)
      setDocs(d.documents); setTotal(d.total)
    } catch { toast({ title: 'خطأ', variant: 'destructive' }) }
    setLoading(false)
  }, [page, statusFilter, riskFilter, toast])

  useEffect(() => { loadDocs() }, [loadDocs])

  const doAction = async (id: string, url: string, successMsg: string) => {
    try {
      await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' } })
      toast({ title: 'تم بنجاح', description: successMsg })
      loadDocs()
    } catch { toast({ title: 'خطأ', variant: 'destructive' }) }
  }

  const handleRequestChanges = async () => {
    if (!reqChangesId || !changesComment.trim()) return
    try {
      await fetch(`/api/valet/documents/${reqChangesId}/request-changes`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ comment: changesComment }) })
      toast({ title: 'تم بنجاح', description: 'تم طلب التعديلات' })
      setReqChangesId(null); setChangesComment('')
      loadDocs()
    } catch { toast({ title: 'خطأ', variant: 'destructive' }) }
  }

  const handleCreateBlank = async () => {
    try {
      const res = await fetch('/api/valet/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'مستند جديد', content: '' }),
      })
      if (!res.ok) throw new Error()
      const doc = await res.json()
      toast({ title: 'تم بنجاح', description: 'تم إنشاء مستند فارغ' })
      store.selectDocument(doc.id)
      store.setCurrentView('document-edit')
    } catch { toast({ title: 'خطأ', description: 'فشل في إنشاء المستند', variant: 'destructive' }) }
  }

  const selectedDoc = docs.find(d => d.id === selectedDocId)

  const handlePrintSelected = async () => {
    if (!selectedDoc) { toast({ title: 'خطأ', description: 'يرجى اختيار مستند أولاً', variant: 'destructive' }); return }
    if (!selectedDoc.content) { toast({ title: 'خطأ', description: 'لا يوجد محتوى للطباعة', variant: 'destructive' }); return }
    setPrintLoading(true)
    try {
      const docData = selectedDoc.content || (await fetcher(`/api/valet/documents/${selectedDoc.id}`)).content
      printDocument(docData, {
        title: selectedDoc.title,
        templateName: selectedDoc.template?.name,
        caseInfo: selectedDoc.case ? { internalNumber: selectedDoc.case.internalNumber, clientName: selectedDoc.case.clientName, courtName: selectedDoc.case.courtName, courtCaseNumber: selectedDoc.case.courtCaseNumber } : undefined,
      })
    } catch { toast({ title: 'خطأ', description: 'فشل في الطباعة', variant: 'destructive' }) }
    setPrintLoading(false)
  }

  const handlePdfSelected = async () => {
    if (!selectedDoc) { toast({ title: 'خطأ', description: 'يرجى اختيار مستند أولاً', variant: 'destructive' }); return }
    setPdfLoading(true)
    try {
      const docData = selectedDoc.content || (await fetcher(`/api/valet/documents/${selectedDoc.id}`)).content
      if (!docData) { toast({ title: 'خطأ', description: 'لا يوجد محتوى لتوليد PDF', variant: 'destructive' }); setPdfLoading(false); return }
      await downloadDocumentPdf(docData, {
        title: selectedDoc.title,
        templateName: selectedDoc.template?.name,
        caseInfo: selectedDoc.case ? { internalNumber: selectedDoc.case.internalNumber, clientName: selectedDoc.case.clientName, courtName: selectedDoc.case.courtName, courtCaseNumber: selectedDoc.case.courtCaseNumber } : undefined,
      })
      toast({ title: 'تم بنجاح', description: 'تم تحميل ملف PDF' })
      if (selectedDoc.status !== 'تم تصديره') {
        await fetch(`/api/valet/documents/${selectedDoc.id}/export`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ format: 'PDF' }) })
        loadDocs()
      }
    } catch { toast({ title: 'خطأ', description: 'فشل في توليد PDF', variant: 'destructive' }) }
    setPdfLoading(false)
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold">المستندات</h1>
          <p className="text-sm text-muted-foreground">جميع المستندات القانونية</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Button variant="outline" onClick={() => store.setCurrentView('templates')}><FileText className="w-4 h-4 ml-2" /> من نموذج</Button>
          <Button onClick={handleCreateBlank} className="bg-brand-600 hover:bg-brand-700 text-white shadow-sm"><Plus className="w-4 h-4 ml-2" /> مستند فارغ</Button>
        </div>
      </div>

      {selectedDocId && selectedDoc && (
        <div className="flex items-center justify-between gap-3 bg-brand-50 border border-brand-200 rounded-lg px-4 py-3">
          <div className="flex items-center gap-2 text-sm text-brand-700">
            <FileText className="w-4 h-4" />
            <span>المستند المحدد: <strong>{selectedDoc.title}</strong></span>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={handlePrintSelected} disabled={printLoading} className="border-brand-300 text-brand-700 hover:bg-brand-100">
              <Printer className="w-4 h-4 ml-1.5" /> {printLoading ? 'جاري...' : 'طباعة'}
            </Button>
            <Button size="sm" variant="outline" onClick={handlePdfSelected} disabled={pdfLoading} className="border-emerald-300 text-emerald-700 hover:bg-emerald-100">
              <Download className="w-4 h-4 ml-1.5" /> {pdfLoading ? 'جاري...' : 'حفظ PDF'}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setSelectedDocId(null)}>
              <X className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      )}

      <Card>
        <CardContent className="p-3">
          <div className="flex flex-wrap gap-3">
            <Select value={statusFilter || '_all'} onValueChange={v => { setStatusFilter(v === '_all' ? '' : v); setPage(1) }}>
              <SelectTrigger className="w-40 h-9 text-sm"><SelectValue placeholder="الحالة" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="_all">كل الحالات</SelectItem>
                {DOC_STATUSES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={riskFilter || '_all'} onValueChange={v => { setRiskFilter(v === '_all' ? '' : v); setPage(1) }}>
              <SelectTrigger className="w-36 h-9 text-sm"><SelectValue placeholder="الخطورة" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="_all">الكل</SelectItem>
                {['منخفضة', 'متوسطة', 'عالية'].map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-xs">العنوان</TableHead>
                <TableHead className="text-xs">القضية</TableHead>
                <TableHead className="text-xs hidden md:table-cell">النوع</TableHead>
                <TableHead className="text-xs">الحالة</TableHead>
                <TableHead className="text-xs hidden lg:table-cell">الخطورة</TableHead>
                <TableHead className="text-xs hidden lg:table-cell">الإصدار</TableHead>
                <TableHead className="text-xs">التاريخ</TableHead>
                <TableHead className="text-xs">إجراءات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? Array.from({ length: 5 }).map((_, i) => <TableRow key={i}><TableCell colSpan={8}><Skeleton className="h-8 w-full" /></TableCell></TableRow>) : docs.map(d => (
                <TableRow key={d.id} className={`cursor-pointer transition-colors ${selectedDocId === d.id ? 'bg-brand-50 border-r-2 border-r-brand-600' : 'hover:bg-ink-50/50'}`} onClick={() => setSelectedDocId(selectedDocId === d.id ? null : d.id)}>
                  <TableCell className="font-medium text-sm hover:text-brand-700" onClick={(e) => { e.stopPropagation(); store.selectDocument(d.id); store.setCurrentView('document-edit') }}>{d.title}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{d.case?.internalNumber || '—'}</TableCell>
                  <TableCell className="text-sm text-muted-foreground hidden md:table-cell">{d.template?.name || d.docType || '—'}</TableCell>
                  <TableCell><Badge className={`text-xs ${statusColor(d.status)}`}>{d.status}</Badge></TableCell>
                  <TableCell className="hidden lg:table-cell">{d.riskLevel ? <Badge className={`text-xs ${riskColor(d.riskLevel)}`}>{d.riskLevel}</Badge> : '—'}</TableCell>
                  <TableCell className="text-sm text-muted-foreground hidden lg:table-cell">v{d.currentVersion}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{formatDate(d.updatedAt)}</TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="icon" className="h-7 w-7" title="عرض وتحرير" onClick={(e) => { e.stopPropagation(); store.selectDocument(d.id); store.setCurrentView('document-edit') }}><Eye className="w-3.5 h-3.5" /></Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7" title="طباعة" onClick={(e) => {
                        e.stopPropagation();
                        if (d.content) {
                          printDocument(d.content, {
                            title: d.title,
                            templateName: d.template?.name,
                            caseInfo: d.case ? { internalNumber: d.case.internalNumber, clientName: d.case.clientName, courtName: d.case.courtName, courtCaseNumber: d.case.courtCaseNumber } : undefined,
                          })
                        } else {
                          toast({ title: 'تنبيه', description: 'لا يوجد محتوى، سيتم فتح المحرر', variant: 'destructive' })
                          store.selectDocument(d.id); store.setCurrentView('document-edit')
                        }
                      }}><Printer className="w-3.5 h-3.5" /></Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7" title="تحميل PDF" onClick={async (e) => {
                        e.stopPropagation();
                        try {
                          const docData = d.content ? d : await fetcher(`/api/valet/documents/${d.id}`)
                          if (docData.content) {
                            await downloadDocumentPdf(docData.content, {
                              title: docData.title,
                              templateName: docData.template?.name,
                              caseInfo: docData.case ? { internalNumber: docData.case.internalNumber, clientName: docData.case.clientName, courtName: docData.case.courtName, courtCaseNumber: docData.case.courtCaseNumber } : undefined,
                            })
                            toast({ title: 'تم تحميل PDF' })
                          }
                          if (d.status !== 'تم تصديره') {
                            await fetch(`/api/valet/documents/${d.id}/export`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ format: 'PDF' }) })
                            loadDocs()
                          }
                        } catch { toast({ title: 'خطأ', variant: 'destructive' }) }
                      }}><Download className="w-3.5 h-3.5" /></Button>
                      {d.status === 'مسودة' && <Button variant="ghost" size="icon" className="h-7 w-7 text-amber-600" title="تقديم للمراجعة" onClick={(e) => { e.stopPropagation(); doAction(d.id, `/api/valet/documents/${d.id}/review`, 'تم تقديم المستند للمراجعة') }}><Send className="w-3.5 h-3.5" /></Button>}
                      {d.status === 'بانتظار مراجعة' && <Button variant="ghost" size="icon" className="h-7 w-7 text-emerald-600" title="اعتماد" onClick={(e) => { e.stopPropagation(); doAction(d.id, `/api/valet/documents/${d.id}/approve`, 'تم اعتماد المستند') }}><CheckCircle className="w-3.5 h-3.5" /></Button>}
                      {d.status === 'بانتظار مراجعة' && <Button variant="ghost" size="icon" className="h-7 w-7 text-rose-500" title="طلب تعديل" onClick={(e) => { e.stopPropagation(); setReqChangesId(d.id) }}><RotateCcw className="w-3.5 h-3.5" /></Button>}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {total > 15 && (
            <div className="flex items-center justify-between p-3 border-t">
              <span className="text-xs text-muted-foreground">{total} مستند</span>
              <div className="flex gap-1">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(p => p - 1)}><ChevronRight className="w-4 h-4" /></Button>
                <span className="text-sm px-3 flex items-center">{page}</span>
                <Button variant="outline" size="sm" disabled={page * 15 >= total} onClick={() => setPage(p => p + 1)}><ChevronLeft className="w-4 h-4" /></Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Request Changes Dialog */}
      <Dialog open={!!reqChangesId} onOpenChange={() => setReqChangesId(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>طلب تعديل</DialogTitle><DialogDescription>أدخل ملاحظات التعديل المطلوبة</DialogDescription></DialogHeader>
          <Textarea value={changesComment} onChange={e => setChangesComment(e.target.value)} rows={3} placeholder="ملاحظات التعديل..." />
          <DialogFooter>
            <Button variant="outline" onClick={() => setReqChangesId(null)}>إلغاء</Button>
            <Button onClick={handleRequestChanges} disabled={!changesComment.trim()}>إرسال</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

/* ================================================================== */
/*  DOCUMENT EDIT VIEW                                                */
/* ================================================================== */
function DocumentEditView({ documentId }: { documentId: string }) {
  const store = useValetStore()
  const { toast } = useToast()
  const [doc, setDoc] = useState<ValetDocument | null>(null)
  const [loading, setLoading] = useState(true)
  const [editContent, setEditContent] = useState('')
  const [saving, setSaving] = useState(false)
  const [reqChangesOpen, setReqChangesOpen] = useState(false)
  const [changesComment, setChangesComment] = useState('')
  const [newComment, setNewComment] = useState('')
  const [pdfLoading, setPdfLoading] = useState(false)
  const [printLoading, setPrintLoading] = useState(false)

  useEffect(() => {
    fetcher(`/api/valet/documents/${documentId}`).then(d => { setDoc(d); setEditContent(d.content || ''); setLoading(false) }).catch(() => { setLoading(false); toast({ title: 'خطأ', variant: 'destructive' }) })
  }, [documentId, toast])

  const handleDownloadPdf = async () => {
    if (!doc?.content) {
      toast({ title: 'خطأ', description: 'لا يوجد محتوى لتوليد PDF', variant: 'destructive' })
      return
    }
    setPdfLoading(true)
    try {
      await downloadDocumentPdf(doc.content, {
        title: doc.title,
        templateName: doc.template?.name,
        disclaimer: doc.template?.disclaimer || doc.draftDisclaimer,
        status: doc.status,
        caseInfo: doc.case ? {
          internalNumber: doc.case.internalNumber,
          clientName: doc.case.clientName,
          courtName: doc.case.courtName,
          courtCaseNumber: doc.case.courtCaseNumber,
        } : undefined,
      })
      toast({ title: 'تم بنجاح', description: 'تم تحميل ملف PDF' })
    } catch (_e: any) {
      toast({ title: 'خطأ', description: 'فشل في توليد PDF', variant: 'destructive' })
    }
    setPdfLoading(false)
  }

  const handlePrint = () => {
    if (!doc?.content) {
      toast({ title: 'خطأ', description: 'لا يوجد محتوى للطباعة', variant: 'destructive' })
      return
    }
    setPrintLoading(true)
    try {
      printDocument(doc.content, {
        title: doc.title,
        templateName: doc.template?.name,
        disclaimer: doc.template?.disclaimer || doc.draftDisclaimer,
        status: doc.status,
        caseInfo: doc.case ? {
          internalNumber: doc.case.internalNumber,
          clientName: doc.case.clientName,
          courtName: doc.case.courtName,
          courtCaseNumber: doc.case.courtCaseNumber,
        } : undefined,
      })
    } catch (_e: any) {
      toast({ title: 'خطأ', description: 'فشل في الطباعة', variant: 'destructive' })
    }
    setPrintLoading(false)
  }

  const handleExport = async () => {
    try {
      const res = await fetch(`/api/valet/documents/${documentId}/export`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ format: 'PDF' }) })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || 'فشل في التصدير')
      }
      const data = await res.json()
      toast({ title: 'تم بنجاح', description: 'تم تصدير المستند' })
      // Generate and download the actual PDF
      if (data.pdfData?.content) {
        setPdfLoading(true)
        await downloadDocumentPdf(data.pdfData.content, {
          title: data.pdfData.title,
          templateName: data.pdfData.templateName,
          disclaimer: data.pdfData.disclaimer,
          status: data.pdfData.status,
          caseInfo: data.pdfData.caseInfo,
          filename: data.pdfData.filename,
        })
        setPdfLoading(false)
      }
      const updated = await fetcher(`/api/valet/documents/${documentId}`)
      setDoc(updated)
    } catch (e: any) {
      toast({ title: 'خطأ', description: e.message || 'فشل في تصدير المستند', variant: 'destructive' })
    }
  }

  const handleSave = async () => {
    if (!doc) return
    setSaving(true)
    try {
      const res = await fetch(`/api/valet/documents/${documentId}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: editContent }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || 'فشل الحفظ')
      }
      const updated = await res.json()
      setDoc(updated); toast({ title: 'تم الحفظ' })
    } catch (e: any) {
      toast({ title: 'خطأ', description: e.message || 'فشل الحفظ', variant: 'destructive' })
    }
    setSaving(false)
  }

  const doAction = async (url: string, successMsg: string, body?: object) => {
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || 'فشل الإجراء')
      }
      toast({ title: 'تم بنجاح', description: successMsg })
      const updated = await fetcher(`/api/valet/documents/${documentId}`)
      setDoc(updated)
      setReqChangesOpen(false); setChangesComment('')
    } catch (e: any) {
      toast({ title: 'خطأ', description: e.message || 'فشل الإجراء', variant: 'destructive' })
    }
  }

  const addComment = async () => {
    if (!newComment.trim()) return
    try {
      await fetch(`/api/valet/documents/${documentId}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: editContent }),
      })
      setNewComment('')
      toast({ title: 'تم إضافة التعليق' })
      const updated = await fetcher(`/api/valet/documents/${documentId}`)
      setDoc(updated)
    } catch { toast({ title: 'خطأ', variant: 'destructive' }) }
  }

  if (loading) return <div className="space-y-4"><Skeleton className="h-24 rounded-xl" /><Skeleton className="h-96 rounded-xl" /></div>
  if (!doc) return null

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <Button variant="ghost" size="icon" onClick={() => store.setCurrentView('documents')}><ArrowRight className="w-5 h-5" /></Button>
        <div className="flex-1 min-w-0">
          <h1 className="text-lg font-bold truncate">{doc.title}</h1>
          <p className="text-xs text-muted-foreground">{doc.case?.internalNumber} — {doc.case?.clientName}</p>
        </div>
        <Badge className={statusColor(doc.status)}>{doc.status}</Badge>
        {doc.riskLevel && <Badge className={riskColor(doc.riskLevel)}>{doc.riskLevel}</Badge>}
        <span className="text-xs text-muted-foreground">الإصدار {doc.currentVersion}</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Editor */}
        <Card className="lg:col-span-2">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">محرر المستند</CardTitle>
              <div className="flex gap-1.5">
                <Button size="sm" variant="outline" onClick={handlePrint} disabled={printLoading || !doc.content} title="طباعة">
                  <Printer className="w-4 h-4" />
                </Button>
                <Button size="sm" variant="outline" onClick={handleDownloadPdf} disabled={pdfLoading || !doc.content} title="حفظ PDF">
                  <Download className="w-4 h-4" />
                </Button>
                <Separator orientation="vertical" className="h-6 mx-1" />
                <Button size="sm" onClick={handleSave} disabled={saving}><FileEdit className="w-4 h-4 ml-1" />{saving ? 'جاري الحفظ...' : 'حفظ'}</Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="relative">
              <Textarea
                value={editContent}
                onChange={e => setEditContent(e.target.value)}
                rows={24}
                className="font-[family-name:var(--font-arabic)] text-sm leading-relaxed resize-y"
                dir="rtl"
              />
              {doc.status === 'مسودة' && (
                <div className="absolute bottom-3 left-3 right-3 p-2 rounded bg-amber-50/90 border border-amber-200">
                  <p className="text-xs text-amber-700 text-center">⚠️ مسودة للمراجعة القانونية – لا تصلح للتقديم قبل اعتماد المحامي</p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Sidebar info */}
        <div className="space-y-4">
          {/* Actions */}
          <Card>
            <CardHeader><CardTitle className="text-base">إجراءات</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {/* Always-available actions */}
              <Button variant="outline" className="w-full" onClick={handlePrint} disabled={printLoading || !doc.content}>
                <Printer className="w-4 h-4 ml-2" /> {printLoading ? 'جاري التحميل...' : 'طباعة المستند'}
              </Button>
              <Button variant="outline" className="w-full" onClick={handleDownloadPdf} disabled={pdfLoading || !doc.content}>
                <Download className="w-4 h-4 ml-2" /> {pdfLoading ? 'جاري توليد PDF...' : 'تحميل PDF'}
              </Button>
              <Separator className="my-1" />
              {/* Status-based actions */}
              {doc.status === 'مسودة' && (
                <Button className="w-full bg-amber-600 hover:bg-amber-700 text-white" onClick={() => doAction(`/api/valet/documents/${documentId}/review`, 'تم تقديم المستند للمراجعة')}>
                  <Send className="w-4 h-4 ml-2" /> تقديم للمراجعة
                </Button>
              )}
              {doc.status === 'بانتظار مراجعة' && (
                <>
                  <Button className="w-full bg-brand-600 hover:bg-brand-700 text-white shadow-sm" onClick={() => doAction(`/api/valet/documents/${documentId}/approve`, 'تم اعتماد المستند داخلياً')}>
                    <CheckCircle className="w-4 h-4 ml-2" /> اعتماد المستند
                  </Button>
                  <Button variant="outline" className="w-full text-rose-600 border-rose-200 hover:bg-rose-50" onClick={() => setReqChangesOpen(true)}>
                    <RotateCcw className="w-4 h-4 ml-2" /> طلب تعديل
                  </Button>
                </>
              )}
              {(doc.status === 'معتمد داخلياً' || doc.status === 'جاهز للتصدير') && (
                <Button className="w-full bg-brand-600 hover:bg-brand-700 text-white shadow-sm" onClick={handleExport} disabled={pdfLoading}>
                  <Download className="w-4 h-4 ml-2" /> {pdfLoading ? 'جاري التصدير...' : 'تصدير وتحميل PDF'}
                </Button>
              )}
              {doc.status === 'تم تصديره' && (
                <Button variant="outline" className="w-full" onClick={handleDownloadPdf} disabled={pdfLoading}>
                  <Download className="w-4 h-4 ml-2" /> {pdfLoading ? 'جاري التحميل...' : 'إعادة تحميل PDF'}
                </Button>
              )}
            </CardContent>
          </Card>

          {/* Version History */}
          <Card>
            <CardHeader><CardTitle className="text-base">سجل الإصدارات</CardTitle></CardHeader>
            <CardContent>
              <div className="space-y-2 max-h-48 overflow-y-auto scrollbar-thin">
                {(doc.versions || []).map((v: any) => (
                  <div key={v.id} className={`flex items-center gap-2 p-2 rounded-lg text-sm ${v.version === doc.currentVersion ? 'bg-brand-50 border border-brand-200' : ''}`}>
                    <Copy className="w-4 h-4 text-muted-foreground" />
                    <span className="font-medium">الإصدار {v.version}</span>
                    <span className="text-xs text-muted-foreground mr-auto">{formatDate(v.createdAt)}</span>
                    {v.version === doc.currentVersion && <Badge className="text-xs bg-brand-600 text-white">الحالي</Badge>}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Comments */}
          <Card>
            <CardHeader><CardTitle className="text-base">التعليقات ({doc.comments?.length || 0})</CardTitle></CardHeader>
            <CardContent>
              <div className="space-y-2 max-h-48 overflow-y-auto scrollbar-thin">
                {(doc.comments || []).map((c: any) => (
                  <div key={c.id} className="p-2 rounded-lg bg-ink-50">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs font-semibold">{c.authorName || 'مجهول'}</span>
                      <span className="text-[10px] text-muted-foreground">{formatDate(c.createdAt)}</span>
                    </div>
                    <p className="text-xs">{c.content}</p>
                  </div>
                ))}
              </div>
              <div className="flex gap-2 mt-3">
                <Input value={newComment} onChange={e => setNewComment(e.target.value)} placeholder="أضف تعليقاً..." className="text-sm" />
                <Button size="sm" onClick={addComment} disabled={!newComment.trim()}>إرسال</Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Request Changes Dialog */}
      <Dialog open={reqChangesOpen} onOpenChange={setReqChangesOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>طلب تعديل</DialogTitle><DialogDescription>أدخل ملاحظات التعديل المطلوبة</DialogDescription></DialogHeader>
          <Textarea value={changesComment} onChange={e => setChangesComment(e.target.value)} rows={3} placeholder="ملاحظات التعديل..." />
          <DialogFooter>
            <Button variant="outline" onClick={() => setReqChangesOpen(false)}>إلغاء</Button>
            <Button onClick={() => doAction(`/api/valet/documents/${documentId}/request-changes`, 'تم طلب التعديلات', { comment: changesComment })} disabled={!changesComment.trim()}>إرسال</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

/* ================================================================== */
/*  SEARCH VIEW                                                       */
/* ================================================================== */
function SearchView() {
  const store = useValetStore()
  const [q, setQ] = useState('')
  const [type, setType] = useState('')
  const [results, setResults] = useState<{ cases?: any[]; documents?: any[]; templates?: any[] }>({})
  const [loading, setLoading] = useState(false)
  const [searched, setSearched] = useState(false)

  useEffect(() => {
    if (!q.trim()) { setResults({}); setSearched(false); return }
    setLoading(true)
    const params = new URLSearchParams({ q })
    if (type) params.set('type', type)
    const timer = setTimeout(() => {
      fetcher(`/api/valet/search?${params}`).then(d => { setResults(d); setLoading(false); setSearched(true) }).catch(() => setLoading(false))
    }, 300)
    return () => clearTimeout(timer)
  }, [q, type])

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">البحث</h1>

      <div className="max-w-2xl">
        <div className="relative">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
          <Input
            id="main-search-input"
            placeholder="ابحث في القضايا، المستندات، النماذج..."
            value={q}
            onChange={e => setQ(e.target.value)}
            className="pr-10 h-11 text-base border-ink-300 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            autoFocus
          />
        </div>
        <div className="flex gap-2 mt-3">
          {[{ v: '', l: 'الكل' }, { v: 'case', l: 'القضايا' }, { v: 'document', l: 'المستندات' }, { v: 'template', l: 'النماذج' }].map(t => (
            <Button key={t.v} variant={type === t.v ? 'default' : 'outline'} size="sm" className={`text-xs ${type === t.v ? 'bg-brand-600 hover:bg-brand-700 text-white' : ''}`} onClick={() => setType(t.v)}>{t.l}</Button>
          ))}
        </div>
      </div>

      {loading && <div className="space-y-2"><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></div>}

      {searched && !loading && (
        <div className="space-y-6">
          {results.cases && results.cases.length > 0 && (
            <div>
              <h2 className="text-sm font-bold text-muted-foreground mb-2 flex items-center gap-2"><Briefcase className="w-4 h-4" /> القضايا ({results.cases.length})</h2>
              <div className="space-y-2">
                {results.cases.map((c: any) => (
                  <Card key={c.id} className="cursor-pointer hover:shadow-sm" onClick={() => { store.selectCase(c.id); store.setCurrentView('case-detail') }}>
                    <CardContent className="p-3 flex items-center gap-3">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold">{c.internalNumber} — {c.clientName}</p>
                        <p className="text-xs text-muted-foreground truncate">{c.subject || c.caseType}</p>
                      </div>
                      <Badge className={`text-xs ${statusColor(c.status)}`}>{c.status}</Badge>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          )}
          {results.documents && results.documents.length > 0 && (
            <div>
              <h2 className="text-sm font-bold text-muted-foreground mb-2 flex items-center gap-2"><Files className="w-4 h-4" /> المستندات ({results.documents.length})</h2>
              <div className="space-y-2">
                {results.documents.map((d: any) => (
                  <Card key={d.id} className="cursor-pointer hover:shadow-sm" onClick={() => { store.selectDocument(d.id); store.setCurrentView('document-edit') }}>
                    <CardContent className="p-3 flex items-center gap-3">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold">{d.title}</p>
                        <p className="text-xs text-muted-foreground">{d.case?.internalNumber} — {d.template?.name || ''}</p>
                      </div>
                      <Badge className={`text-xs ${statusColor(d.status)}`}>{d.status}</Badge>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          )}
          {results.templates && results.templates.length > 0 && (
            <div>
              <h2 className="text-sm font-bold text-muted-foreground mb-2 flex items-center gap-2"><FileText className="w-4 h-4" /> النماذج ({results.templates.length})</h2>
              <div className="space-y-2">
                {results.templates.map((t: any) => (
                  <Card key={t.id} className="cursor-pointer hover:shadow-sm" onClick={() => { store.selectTemplate(t.id); store.setCurrentView('template-fill') }}>
                    <CardContent className="p-3 flex items-center gap-3">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold">{t.name}</p>
                        <p className="text-xs text-muted-foreground">{t.category} — {t.description || ''}</p>
                      </div>
                      <Badge className={`text-xs ${riskColor(t.riskLevel)}`}>{t.riskLevel}</Badge>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          )}
          {(!results.cases?.length && !results.documents?.length && !results.templates?.length) && (
            <div className="text-center py-12"><Search className="w-12 h-12 text-muted-foreground/30 mx-auto mb-3" /><p className="text-muted-foreground">لا توجد نتائج لـ &quot;{q}&quot;</p></div>
          )}
        </div>
      )}
    </div>
  )
}

/* ================================================================== */
/*  AUDIT LOG VIEW                                                    */
/* ================================================================== */
function AuditLogView() {
  const [logs, setLogs] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [actionFilter, setActionFilter] = useState('')
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)

  const loadLogs = useCallback(async () => {
    setLoading(true)
    const params = new URLSearchParams({ page: String(page), limit: '30' })
    if (actionFilter) params.set('action', actionFilter)
    try {
      const d = await fetcher(`/api/valet/audit?${params}`)
      setLogs(d.logs); setTotal(d.total)
    } catch {}
    setLoading(false)
  }, [page, actionFilter])

  useEffect(() => { loadLogs() }, [loadLogs])

  const actionLabels: Record<string, string> = {
    CREATE_CASE: 'إنشاء قضية', UPDATE_CASE: 'تحديث قضية', ARCHIVE_CASE: 'أرشفة قضية',
    CREATE_DOCUMENT: 'إنشاء مستند', UPDATE_DOCUMENT: 'تحديث مستند', UPDATE_DOCUMENT_STATUS: 'تغيير حالة مستند',
    SUBMIT_FOR_REVIEW: 'تقديم للمراجعة', APPROVE_DOCUMENT: 'اعتماد مستند',
    REQUEST_CHANGES: 'طلب تعديل', EXPORT_DOCUMENT: 'تصدير مستند',
  }

  const actionIcons: Record<string, any> = {
    CREATE_CASE: Plus, UPDATE_CASE: FileEdit, ARCHIVE_CASE: Copy,
    CREATE_DOCUMENT: FileText, SUBMIT_FOR_REVIEW: Send, APPROVE_DOCUMENT: CheckCircle,
    REQUEST_CHANGES: RotateCcw, EXPORT_DOCUMENT: Download,
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">سجل التدقيق</h1>
        <p className="text-sm text-muted-foreground">تتبع جميع العمليات والتغييرات</p>
      </div>

      <Card>
        <CardContent className="p-3">
          <Select value={actionFilter || '_all'} onValueChange={v => { setActionFilter(v === '_all' ? '' : v); setPage(1) }}>
            <SelectTrigger className="w-56 h-9 text-sm"><SelectValue placeholder="نوع العملية" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="_all">جميع العمليات</SelectItem>
              {AUDIT_ACTIONS.map(a => <SelectItem key={a} value={a}>{actionLabels[a] || a}</SelectItem>)}
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      <div className="relative">
        <div className="absolute right-5 top-0 bottom-0 w-0.5 bg-border" />
        <div className="space-y-3 mr-10">
          {loading ? Array.from({ length: 8 }).map((_, i) => <div key={i} className="flex items-start gap-3"><Skeleton className="w-8 h-8 rounded-full" /><div className="flex-1"><Skeleton className="h-4 w-48 mb-1" /><Skeleton className="h-3 w-32" /></div></div>) : logs.map(l => {
            const Icon = actionIcons[l.action] || CircleDot
            return (
              <div key={l.id} className="relative flex items-start gap-3 group">
                <div className="absolute -right-[33px] top-1 w-5 h-5 rounded-full bg-card border-2 border-brand-600 flex items-center justify-center z-10">
                  <Icon className="w-3 h-3 text-brand-600" />
                </div>
                <Card className="flex-1 group-hover:shadow-sm transition-shadow">
                  <CardContent className="p-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold">{l.userName || 'نظام'}</span>
                        <Badge variant="neutral" className="text-xs">{actionLabels[l.action] || l.action}</Badge>
                      </div>
                      <span className="text-xs text-muted-foreground">{formatDateTime(l.createdAt)}</span>
                    </div>
                    {l.case && <p className="text-xs text-muted-foreground mt-1">القضية: {l.case.internalNumber} — {l.case.clientName}</p>}
                  </CardContent>
                </Card>
              </div>
            )
          })}
        </div>
      </div>

      {total > 30 && (
        <div className="flex justify-center gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(p => p - 1)}><ChevronRight className="w-4 h-4" /></Button>
          <span className="text-sm px-3 flex items-center">{page}</span>
          <Button variant="outline" size="sm" disabled={page * 30 >= total} onClick={() => setPage(p => p + 1)}><ChevronLeft className="w-4 h-4" /></Button>
        </div>
      )}
    </div>
  )
}
