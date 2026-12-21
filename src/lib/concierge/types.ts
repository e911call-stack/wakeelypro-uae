/**
 * Legal Aid Concierge — shared types (pure data, client + server safe).
 *
 * The concierge is Phase 2 of the assistant vision: the Phase 1 receptionist
 * (src/lib/assistant.ts) explained the site and routed visitors; the concierge
 * keeps that informational layer and adds STRUCTURED TOOL EXECUTION —
 * bilingual tool schemas the engine resolves against platform actions
 * (service/template filtering, case tracking, document wizards, provider
 * contact).
 *
 * Everything in src/lib/concierge is pure and testable: no DOM, no network.
 * The component (src/components/concierge/*) renders turns and executes tool
 * calls; /api/concierge/track is the only server dependency (case lookup).
 *
 * The turn interface is intentionally shaped so a future LLM brain can produce
 * the same ConciergeTurn objects (the Phase 1 file designed
 * getAssistantIntent for exactly that kind of swap).
 */

import type { AssistantLocale, Bilingual } from "@/lib/assistant";

export type ConciergeLocale = AssistantLocale; // "ar" | "en"
export type { Bilingual };

/* ------------------------------------------------------------------ */
/* Tool layer                                                          */
/* ------------------------------------------------------------------ */

export type ConciergeToolName =
  | "filter_legal_services"
  | "track_case"
  | "open_document_wizard"
  | "contact_provider";

/** What the filter tool can look at. */
export type FilterKind = "services" | "templates" | "lawyers" | "qa";

/** Wizard targets: a contract template slug, or the analysis intake flow. */
export type WizardTarget = string; // e.g. "employment-contract" | "document_analysis"

/** How the user wants to reach a provider. */
export type ContactChannel = "booking" | "message" | "qa";

export type FilterToolArgs = {
  kind: FilterKind;
  /** Practice-area scope (maps to /lawyers?spec= and template categories). */
  practiceArea?: string;
  /** Optional city scope for lawyer results. */
  city?: string;
};

export type TrackToolArgs = {
  reference: string;
};

export type WizardToolArgs = {
  target: WizardTarget;
  mode: "draft" | "review";
};

export type ContactToolArgs = {
  channel: ContactChannel;
  practiceArea?: string;
};

export type ConciergeToolCall =
  | { name: "filter_legal_services"; args: FilterToolArgs }
  | { name: "track_case"; args: TrackToolArgs }
  | { name: "open_document_wizard"; args: WizardToolArgs }
  | { name: "contact_provider"; args: ContactToolArgs };

/**
 * JSON-schema-style tool parameter descriptors (framework-neutral, bilingual).
 * Mirrors the spirit of src/lib/legal-corpus/tool-declarations.ts so a future
 * LLM brain can hand these straight to a function-calling provider.
 */
export interface ToolParamDef {
  type: "string" | "boolean" | "number";
  enum?: string[];
  description: Bilingual;
}

export interface ToolDeclaration {
  name: ConciergeToolName;
  description: Bilingual;
  parameters: Record<string, ToolParamDef>;
}

/* ------------------------------------------------------------------ */
/* Cards (structured tool results the UI renders inline in chat)       */
/* ------------------------------------------------------------------ */

export interface CatalogCardItem {
  id: string;
  title: Bilingual;
  meta?: Bilingual;
  href: string;
}

export interface CatalogCard {
  type: "catalog";
  heading: Bilingual;
  items: CatalogCardItem[];
  moreHref?: string;
  moreLabel?: Bilingual;
}

export type StatusTone = "info" | "success" | "warning" | "danger";

export interface CaseStatusCard {
  type: "case_status";
  reference: string;
  kindLabel: Bilingual;
  statusLabel: Bilingual;
  statusTone: StatusTone;
  details: Bilingual[];
  href?: string;
  hrefLabel?: Bilingual;
}

export type ConciergeCard = CatalogCard | CaseStatusCard;

/* ------------------------------------------------------------------ */
/* Conversation                                                        */
/* ------------------------------------------------------------------ */

export interface ConciergeAction {
  label: Bilingual;
  href: string;
}

/**
 * Dialog memory carried between turns. `pendingTool` is set when the engine
 * asked for a missing slot (e.g. "أعطني رقم الطلب" for track_case) so the
 * NEXT message — even a bare reference number — completes the tool call.
 */
export interface DialogContext {
  pendingTool?: ConciergeToolName;
}

export interface ConciergeTurnInput {
  text: string;
  /** Fallback locale when the message itself gives no language signal. */
  fallbackLocale?: ConciergeLocale;
  context: DialogContext;
}

export interface ConciergeTurn {
  /** Language the engine chose to REPLY in (auto-detected from the message). */
  locale: ConciergeLocale;
  /** Reply body, already rendered in `locale` (single language). */
  text: string;
  system?: boolean;
  cards?: ConciergeCard[];
  actions?: ConciergeAction[];
  /** The client executes this after showing the reply (fetch/navigate). */
  toolCall?: ConciergeToolCall;
  /** Updated dialog memory the caller must carry into the next turn. */
  context: DialogContext;
  /**
   * Set when the deterministic engine has no good answer for this message
   * (no intent, no tool, no pending slot). The client may then ask
   * /api/concierge/chat to escalate the turn to the LLM brain, which either
   * drafts a helpful reply or picks a tool call — falling back to this turn
   * when the brain is unavailable or declines.
   */
  escalatable?: boolean;
  /** True when this turn was drafted/decided by the LLM brain (rendered with
   *  an AI-assisted note under the reply). */
  ai?: boolean;
}

/* ------------------------------------------------------------------ */
/* /api/concierge/track response (server → client contract)            */
/* ------------------------------------------------------------------ */

export type TrackResult =
  | { kind: "auth_required" }
  | { kind: "not_found"; reference: string }
  | { kind: "error" }
  | {
      kind: "matter";
      id: string;
      status: string;
      title: string;
      updatedAt: string;
      lawyerName?: string;
      practiceAreaName?: { ar?: string | null; en?: string | null };
    }
  | {
      kind: "appointment";
      id: string;
      status: string;
      startAt: string;
      lawyerName?: string;
      paymentRef?: string;
    }
  | {
      kind: "consultation";
      id: string;
      status: string;
      createdAt: string;
      lawyerName?: string;
    };
