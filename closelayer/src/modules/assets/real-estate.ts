import { z } from "zod";
import { idText, optText, withBaseline } from "./common";
import type { AssetClassModule } from "./types";

export const realEstateModule: AssetClassModule = {
  key: "real_estate",
  label: "Real estate",
  plural: "Real estate",
  description: "Residential and commercial property with land-registry title review.",
  identifierFields: [
    { name: "cadastral_reference", label: "Cadastral / parcel reference", required: true },
    { name: "land_registry_volume", label: "Land registry volume / folio" },
  ],
  attributeFields: [
    { name: "property_type", label: "Property type", required: true },
    { name: "land_area_sqm", label: "Land area (m²)", type: "number" },
    { name: "tenure", label: "Tenure", required: true },
  ],
  identifierSchema: z.object({
    cadastral_reference: idText("Cadastral reference"),
    land_registry_volume: optText,
  }).transform((o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Record<string, string>),
  attributeSchema: z.object({
    property_type: z.string().trim().min(2).max(80),
    land_area_sqm: z.coerce.number().int().min(1).max(10_000_000).optional(),
    tenure: z.string().trim().min(2).max(40),
  }).transform((o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Record<string, string | number>),
  templates: [{
    key: "real_estate.residential_purchase",
    label: "Residential property purchase",
    description: "Preliminary contract, searches, planning review and completion.",
    defaultDepositBps: 1000,
    documentChecklist: ["Preliminary sale contract", "Title extract", "Planning & building compliance", "Environmental / technical reports", "Deed of sale"],
    conditions: withBaseline([
      { code: "title.land_registry", title: "Land registry title extract reviewed", description: "Title, easements and charges reviewed by counsel.", category: "documentation", responsible: "buyer_counsel", required: true, requiresEvidence: true, verification: { kind: "title_search", subject: "seller" } },
      { code: "regulatory.planning", title: "Planning and building compliance confirmed", description: "No outstanding planning breaches.", category: "regulatory", responsible: "seller_counsel", required: true, requiresEvidence: true },
      { code: "inspection.technical", title: "Technical and environmental diagnostics", description: "Statutory diagnostics delivered to the buyer.", category: "inspection", responsible: "seller", required: true, requiresEvidence: true },
      { code: "legal.deed", title: "Deed of sale in agreed form", description: "Final deed agreed by both counsel / notary.", category: "legal", responsible: "buyer_counsel", required: true },
    ]),
  }],
};
