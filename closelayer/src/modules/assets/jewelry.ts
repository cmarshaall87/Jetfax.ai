import { z } from "zod";
import { idText, optText, withBaseline } from "./common";
import type { AssetClassModule } from "./types";

const clean = <T extends Record<string, unknown>>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

export const jewelryModule: AssetClassModule = {
  key: "jewelry",
  label: "Jewelry & gemstones",
  plural: "Jewelry",
  description: "High-value jewelry and gemstones with laboratory grading, provenance and secure handover.",
  identifierFields: [
    { name: "lab_report_ref", label: "Laboratory grading report no.", required: true },
    { name: "inscription", label: "Girdle inscription / maker's mark" },
  ],
  attributeFields: [
    { name: "description", label: "Piece description", required: true },
    { name: "principal_stone", label: "Principal stone" },
    { name: "carat_weight", label: "Carat weight", type: "number" },
  ],
  identifierSchema: z.object({ lab_report_ref: idText("Laboratory report number"), inscription: optText })
    .transform((o) => clean(o) as Record<string, string>),
  attributeSchema: z.object({
    description: z.string().trim().min(2).max(160),
    principal_stone: optText,
    carat_weight: z.coerce.number().positive().max(10_000).optional(),
  }).transform((o) => clean(o) as Record<string, string | number>),
  templates: [{
    key: "jewelry.private_sale",
    label: "Private jewelry sale",
    description: "Grading-report verification, provenance and conflict-free declarations, independent appraisal and insured handover.",
    defaultDepositBps: 1000,
    documentChecklist: ["Laboratory grading report", "Provenance file", "Independent appraisal", "Bill of sale"],
    conditions: withBaseline([
      { code: "inspection.lab_report", title: "Grading report matched to the piece", description: "Independent gemmologist confirms the piece matches the laboratory report.", category: "inspection", responsible: "buyer", required: true, requiresEvidence: true },
      { code: "documentation.provenance", title: "Provenance and sourcing declarations reviewed", description: "Ownership history and sourcing declarations reviewed by counsel.", category: "documentation", responsible: "buyer_counsel", required: true, requiresEvidence: true },
      { code: "legal.bill_of_sale", title: "Bill of sale executed and held pending closing", description: "Released to the buyer on escrow confirmation.", category: "legal", responsible: "seller_counsel", required: true, requiresEvidence: true },
    ]),
  }],
};
