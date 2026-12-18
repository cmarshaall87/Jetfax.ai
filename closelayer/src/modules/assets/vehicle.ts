import { z } from "zod";
import { idText, withBaseline } from "./common";
import type { AssetClassModule } from "./types";

export const vehicleModule: AssetClassModule = {
  key: "vehicle",
  label: "Collector vehicle",
  plural: "Vehicles",
  description: "Collector and high-value vehicles with VIN, history and registration review.",
  identifierFields: [{ name: "vin", label: "VIN / chassis number", placeholder: "17 characters", required: true }],
  attributeFields: [
    { name: "make", label: "Make", required: true },
    { name: "model", label: "Model", required: true },
    { name: "year", label: "Year", type: "number", required: true },
  ],
  identifierSchema: z.object({ vin: idText("VIN", /^[A-HJ-NPR-Z0-9]{11,17}$/) }),
  attributeSchema: z.object({
    make: z.string().trim().min(1).max(80),
    model: z.string().trim().min(1).max(80),
    year: z.coerce.number().int().min(1885).max(2100),
  }),
  templates: [{
    key: "vehicle.collector_sale",
    label: "Collector vehicle sale",
    description: "History file, inspection and registration transfer.",
    defaultDepositBps: 1000,
    documentChecklist: ["Registration certificate", "History file", "Inspection report", "Bill of sale"],
    conditions: withBaseline([
      { code: "inspection.marque_specialist", title: "Marque specialist inspection", description: "Matching-numbers and condition inspection.", category: "inspection", responsible: "buyer", required: true, requiresEvidence: true },
      { code: "title.registration", title: "Registration and lien check clear", description: "No finance or theft markers.", category: "documentation", responsible: "buyer_counsel", required: true, requiresEvidence: true, verification: { kind: "title_search", subject: "seller" } },
    ]),
  }],
};
