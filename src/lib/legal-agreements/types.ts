/**
 * Legal-agreement template/dispatch types (client-safe: no server imports).
 *
 * A template definition is CODE (versioned with the repo) describing:
 *  - fillable party variables (fields) — filled per contract by Super Admin
 *  - who signs (one signer per party, name/email taken from fields)
 *  - the default body sections (Arabic legal text with {{field}} tokens)
 *
 * The template BODY can additionally be edited by Super Admins in the UI;
 * the DB row (LegalAgreementTemplate.body) then overrides this default.
 * Every dispatch snapshots the body + fields at creation and freezes them
 * (SHA-256) at send time.
 */

export interface AgreementSection {
  headingAr: string;
  paragraphsAr: string[];
}

export type AgreementFieldType = "text" | "email" | "tel" | "id";

export interface AgreementFieldDef {
  /** Flat key, e.g. "partyA.companyName". Stored in dispatch.fields. */
  key: string;
  party: "A" | "B";
  group: "party" | "signer";
  labelAr: string;
  labelEn: string;
  type: AgreementFieldType;
  required: boolean;
  defaultValue?: string;
  placeholderAr?: string;
}

export interface AgreementPartyDef {
  /** "A" | "B" — matches AgreementSigner.partyKey suffix ("partyA"). */
  key: "A" | "B";
  labelAr: string;
  labelEn: string;
  /** Field holding the organisation/person name shown in signature block. */
  nameFieldKey: string;
  signerNameFieldKey: string;
  signerEmailFieldKey: string;
}

export interface AgreementTemplateDef {
  slug: string;
  titleAr: string;
  titleEn: string;
  categoryAr: string;
  version: number;
  fields: AgreementFieldDef[];
  parties: AgreementPartyDef[];
  sections: AgreementSection[];
}

/** Values filled per contract. Keys are AgreementFieldDef.key. */
export type AgreementFieldValues = Record<string, string>;
