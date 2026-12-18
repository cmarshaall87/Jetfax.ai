import { z } from "zod";
import { idText, optText, withBaseline } from "./common";
import type { AssetClassModule } from "./types";

export const fineArtModule: AssetClassModule = {
  key: "fine_art",
  label: "Fine art",
  plural: "Fine art",
  description: "Works of art with provenance, authenticity and export-licence review.",
  identifierFields: [
    { name: "catalogue_reference", label: "Catalogue raisonné / inventory ref.", required: true },
    { name: "loss_register_ref", label: "Stolen-art register search ref." },
  ],
  attributeFields: [
    { name: "artist", label: "Artist", required: true },
    { name: "title_of_work", label: "Title of work", required: true },
    { name: "year", label: "Year", type: "number" },
    { name: "medium", label: "Medium" },
  ],
  identifierSchema: z.object({
    catalogue_reference: idText("Catalogue reference"),
    loss_register_ref: optText,
  }).transform((o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Record<string, string>),
  attributeSchema: z.object({
    artist: z.string().trim().min(2).max(120),
    title_of_work: z.string().trim().min(1).max(160),
    year: z.coerce.number().int().min(1000).max(2100).optional(),
    medium: optText,
  }).transform((o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Record<string, string | number>),
  templates: [{
    key: "fine_art.private_sale",
    label: "Private art sale",
    description: "Provenance and authenticity review, condition report, export licence and secure handover.",
    defaultDepositBps: 2000,
    documentChecklist: ["Provenance file", "Authenticity opinion", "Condition report", "Export licence", "Bill of sale"],
    conditions: withBaseline([
      { code: "provenance.review", title: "Provenance file reviewed", description: "Chain of ownership and register search reviewed.", category: "documentation", responsible: "buyer_counsel", required: true, requiresEvidence: true },
      { code: "inspection.condition_report", title: "Condition report accepted", description: "Independent conservator condition report.", category: "inspection", responsible: "buyer", required: true, requiresEvidence: true },
      { code: "regulatory.export_licence", title: "Export licence obtained (if required)", description: "Cultural-goods export licence for the destination.", category: "regulatory", responsible: "seller_counsel", required: true, requiresEvidence: true },
    ]),
  }],
};
