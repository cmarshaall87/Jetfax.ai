import { z } from "zod";
import { idText, optText, withBaseline } from "./common";
import type { AssetClassModule } from "./types";

export const commercialEquipmentModule: AssetClassModule = {
  key: "commercial_equipment",
  label: "Commercial equipment",
  plural: "Commercial equipment",
  description: "Industrial and transport equipment with serial-number, lien and acceptance testing.",
  identifierFields: [
    { name: "serial_number", label: "Serial number", required: true },
    { name: "asset_tag", label: "Asset tag" },
  ],
  attributeFields: [
    { name: "manufacturer", label: "Manufacturer", required: true },
    { name: "equipment_type", label: "Equipment type", required: true },
    { name: "year", label: "Year", type: "number" },
  ],
  identifierSchema: z.object({ serial_number: idText("Serial number"), asset_tag: optText })
    .transform((o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Record<string, string>),
  attributeSchema: z.object({
    manufacturer: z.string().trim().min(1).max(120),
    equipment_type: z.string().trim().min(2).max(120),
    year: z.coerce.number().int().min(1950).max(2100).optional(),
  }).transform((o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Record<string, string | number>),
  templates: [{
    key: "commercial_equipment.asset_sale",
    label: "Equipment asset sale",
    description: "Lien search, factory acceptance test and delivery.",
    defaultDepositBps: 1500,
    documentChecklist: ["Purchase agreement", "Lien search", "Acceptance test report", "Bill of sale"],
    conditions: withBaseline([
      { code: "title.lien_search", title: "Lien / security-interest search clear", description: "Registry search for security interests.", category: "documentation", responsible: "buyer_counsel", required: true, requiresEvidence: true, verification: { kind: "title_search", subject: "seller" } },
      { code: "inspection.acceptance_test", title: "Acceptance test passed", description: "Factory or site acceptance test.", category: "inspection", responsible: "buyer", required: true, requiresEvidence: true },
    ]),
  }],
};
