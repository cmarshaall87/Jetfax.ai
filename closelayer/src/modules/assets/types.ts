import type { z } from "zod";
import type { AssetClass, ConditionCategory, FundingKind, PartyRole, VerificationRecord } from "@/core/types";

/**
 * Asset-class modules define everything that is specific to one kind of asset:
 * identifiers, attributes, transaction templates and the verification /
 * closing-condition rules. The core transaction engine never imports these;
 * services use them only to INSTANTIATE records.
 */
export interface FieldSpec { name: string; label: string; placeholder?: string; required?: boolean; type?: "text" | "number" }

export interface ConditionTemplate {
  code: string;
  title: string;
  description: string;
  category: ConditionCategory;
  responsible: Exclude<PartyRole, "observer">;
  required: boolean;
  requiresEvidence?: boolean;
  verification?: { kind: VerificationRecord["kind"]; subject: "buyer" | "seller" };
  fundingKind?: FundingKind;
}

export interface TransactionTemplate {
  key: string;
  label: string;
  description: string;
  defaultDepositBps: number;
  conditions: ConditionTemplate[];
  documentChecklist: string[];
}

export interface AssetClassModule {
  key: AssetClass;
  label: string;
  plural: string;
  description: string;
  identifierFields: FieldSpec[];
  attributeFields: FieldSpec[];
  identifierSchema: z.ZodType<Record<string, string>>;
  attributeSchema: z.ZodType<Record<string, string | number | boolean>>;
  templates: TransactionTemplate[];
}
