import { z } from "zod";
import { idText, optText, withBaseline } from "./common";
import type { AssetClassModule } from "./types";

export const aircraftModule: AssetClassModule = {
  key: "aircraft",
  label: "Business aircraft",
  plural: "Aircraft",
  description: "Business jets and turboprops with registry and maintenance-record review.",
  identifierFields: [
    { name: "registration_mark", label: "Registration mark", placeholder: "e.g. HB-ABC", required: true },
    { name: "manufacturer_serial_number", label: "Manufacturer serial number (MSN)", required: true },
  ],
  attributeFields: [
    { name: "manufacturer", label: "Manufacturer", required: true },
    { name: "model", label: "Model", required: true },
    { name: "year_of_manufacture", label: "Year of manufacture", type: "number", required: true },
    { name: "airframe_hours", label: "Airframe hours", type: "number" },
  ],
  identifierSchema: z.object({
    registration_mark: idText("Registration mark", /^[A-Z0-9]{1,3}-?[A-Z0-9]{1,6}$/),
    manufacturer_serial_number: idText("MSN"),
  }),
  attributeSchema: z.object({
    manufacturer: z.string().trim().min(2).max(120),
    model: z.string().trim().min(1).max(80),
    year_of_manufacture: z.coerce.number().int().min(1950).max(2100),
    airframe_hours: z.coerce.number().int().min(0).max(200000).optional(),
    note: optText,
  }).transform((o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Record<string, string | number>),
  templates: [{
    key: "aircraft.pre_owned_sale",
    label: "Pre-owned aircraft purchase (APA-style)",
    description: "Aircraft purchase agreement with pre-purchase inspection, registry deregistration and technical acceptance.",
    defaultDepositBps: 1000,
    documentChecklist: ["Aircraft purchase agreement", "Pre-purchase inspection report", "Maintenance records summary", "Registry deregistration / IDERA", "Bill of sale", "Technical acceptance certificate"],
    conditions: withBaseline([
      { code: "inspection.pre_purchase", title: "Pre-purchase inspection completed", description: "PPI at an approved maintenance facility; discrepancies resolved or priced.", category: "inspection", responsible: "buyer", required: true, requiresEvidence: true },
      { code: "records.maintenance_review", title: "Maintenance records review", description: "Logbooks and programme status reviewed.", category: "documentation", responsible: "buyer_broker", required: true, requiresEvidence: true },
      { code: "title.registry_search", title: "Registry and international-interest search clear", description: "No undisclosed liens or registered interests.", category: "documentation", responsible: "buyer_counsel", required: true, requiresEvidence: true, verification: { kind: "title_search", subject: "seller" } },
      { code: "legal.bill_of_sale", title: "Warranty bill of sale executed", description: "Held in escrow pending closing.", category: "legal", responsible: "seller_counsel", required: true, requiresEvidence: true },
      { code: "delivery.technical_acceptance", title: "Technical acceptance signed", description: "Buyer accepts the aircraft at the delivery location.", category: "legal", responsible: "buyer_counsel", required: true },
    ]),
  }],
};
