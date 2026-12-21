import { create } from 'zustand'

export interface ValetState {
  currentView: 'dashboard' | 'cases' | 'case-detail' | 'case-new' | 'templates' | 'template-fill' | 'documents' | 'document-edit' | 'search' | 'audit-log'
  selectedCaseId: string | null
  selectedTemplateId: string | null
  selectedDocumentId: string | null
  sidebarOpen: boolean
  setCurrentView: (view: ValetState['currentView']) => void
  selectCase: (id: string | null) => void
  selectTemplate: (id: string | null) => void
  selectDocument: (id: string | null) => void
  toggleSidebar: () => void
  setSidebarOpen: (open: boolean) => void
}

export const useValetStore = create<ValetState>((set) => ({
  currentView: 'dashboard',
  selectedCaseId: null,
  selectedTemplateId: null,
  selectedDocumentId: null,
  sidebarOpen: true,
  setCurrentView: (view) => set({ currentView: view }),
  selectCase: (id) => set({ selectedCaseId: id }),
  selectTemplate: (id) => set({ selectedTemplateId: id }),
  selectDocument: (id) => set({ selectedDocumentId: id }),
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  setSidebarOpen: (open) => set({ sidebarOpen: open }),
}))
