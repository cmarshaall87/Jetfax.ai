import { z } from "zod";
import { idText, optText, withBaseline } from "./common";
import type { AssetClassModule } from "./types";

export const yachtModule: AssetClassModule = {
  key: "yacht",
  label: "Superyacht",
  plural: "Superyachts",
  description: "Motor and sailing yachts above 24m, registered under a flag state.",
  identifierFields: [
    { name: "imo_number", label: "IMO number", placeholder: "7 digits", required: true },
    { name: "hull_identification", label: "Hull identification", placeholder: "Builder hull ID", required: true },
    { name: "official_number", label: "Official / registry number" },
    { name: "call_sign", label: "Call sign" },
  ],
  attributeFields: [
    { name: "builder", label: "Builder", required: true },
    { name: "year_built", label: "Year built", type: "number", required: true },
    { name: "length_overall_m", label: "Length overall (m)", required: true },
    { name: "flag", label: "Flag state", required: true },
    { name: "gross_tonnage", label: "Gross tonnage", type: "number" },
  ],
  identifierSchema: z.object({
    imo_number: idText("IMO number", /^\d{7}$/),
    hull_identification: idText("Hull identification"),
    official_number: optText,
    call_sign: optText,
  }).transform((o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Record<string, string>),
  attributeSchema: z.object({
    builder: z.string().trim().min(2).max(120),
    year_built: z.coerce.number().int().min(1900).max(2100),
    length_overall_m: z.string().trim().regex(/^\d{1,3}(\.\d{1,2})?$/, "length in metres, e.g. 62.4"),
    flag: z.string().trim().min(2).max(80),
    gross_tonnage: z.coerce.number().int().min(1).max(100000).optional(),
  }).transform((o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Record<string, string | number>),
  templates: [{
    key: "yacht.brokered_sale",
    label: "Brokered superyacht sale (MoA-style)",
    description: "Memorandum-of-agreement structure with 10% deposit, sea trial, survey and title conditions.",
    defaultDepositBps: 1000,
    documentChecklist: ["Certificate of Registry", "Builder's certificate / chain of title", "Memorandum of Agreement", "Sea trial report", "Condition survey", "Class status confirmation", "Bill of sale", "Protocol of delivery and acceptance"],
    conditions: withBaseline([
      { code: "inspection.sea_trial", title: "Sea trial completed and accepted", description: "Sea trial undertaken per the agreement; acceptance recorded with the trial report.", category: "inspection", responsible: "buyer_broker", required: true, requiresEvidence: true },
      { code: "inspection.condition_survey", title: "Out-of-water condition survey accepted", description: "Independent survey; report accepted by the buyer.", category: "inspection", responsible: "buyer", required: true, requiresEvidence: true },
      { code: "title.clear_title", title: "Title search: no undisclosed encumbrances", description: "Registry search confirms no undisclosed mortgages or liens.", category: "documentation", responsible: "buyer_counsel", required: true, requiresEvidence: true, verification: { kind: "title_search", subject: "seller" } },
      { code: "title.mortgage_discharge", title: "Discharge of any registered mortgage", description: "Lender's deed of discharge held for release at closing.", category: "legal", responsible: "seller_counsel", required: true, requiresEvidence: true },
      { code: "class.in_class", title: "Classification status confirmed in class", description: "Class society confirms no outstanding recommendations.", category: "documentation", responsible: "seller_broker", required: true, requiresEvidence: true },
      { code: "legal.bill_of_sale", title: "Bill of sale executed and held in escrow", description: "Executed bill of sale lodged with the escrow partner pending closing.", category: "legal", responsible: "seller_counsel", required: true, requiresEvidence: true },
      { code: "delivery.protocol", title: "Protocol of delivery and acceptance agreed", description: "Agreed in final form by both counsel.", category: "legal", responsible: "buyer_counsel", required: true },
      { code: "regulatory.flag_registration", title: "New flag registration application filed", description: "Optional pre-closing registration filing.", category: "regulatory", responsible: "buyer_counsel", required: false },
    ]),
  }],
};
