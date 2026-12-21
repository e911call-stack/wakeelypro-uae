import {
  STRATEGIC_COOPERATION_TEMPLATE,
  AGREEMENT_ANNEX_TEMPLATE,
} from "./strategic-cooperation";
import type { AgreementTemplateDef } from "./types";

/**
 * Registry of agreement templates known to the codebase.
 *
 * To add a future contract: create its definition (like
 * strategic-cooperation.ts), register it here, and it appears in
 * /admin/contracts/new automatically. Field definitions live in code;
 * body text can then be refined by Super Admins in the template editor
 * (stored in LegalAgreementTemplate.body, versioned).
 */
export const AGREEMENT_TEMPLATES: AgreementTemplateDef[] = [
  STRATEGIC_COOPERATION_TEMPLATE,
  AGREEMENT_ANNEX_TEMPLATE,
];

export function getTemplateDef(slug: string): AgreementTemplateDef | null {
  return AGREEMENT_TEMPLATES.find((t) => t.slug === slug) ?? null;
}
