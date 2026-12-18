import { z } from "zod";
import { idText, optText, withBaseline } from "./common";
import type { AssetClassModule } from "./types";

const clean = <T extends Record<string, unknown>>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

export const preciousMetalsModule: AssetClassModule = {
  key: "precious_metals",
  label: "Precious metals",
  plural: "Precious metals",
  description: "Allocated bullion held in an independent vault, with bar-list, assay and custody-transfer review.",
  identifierFields: [
    { name: "bar_list_ref", label: "Bar list / allocation reference", required: true },
    { name: "vault_account_ref", label: "Vault account reference (fictional)" },
  ],
  attributeFields: [
    { name: "metal", label: "Metal (gold, silver, platinum, palladium)", required: true },
    { name: "fine_weight_oz", label: "Fine weight (troy oz)", type: "number", required: true },
    { name: "vault_location", label: "Vault location" },
  ],
  identifierSchema: z.object({ bar_list_ref: idText("Bar list reference"), vault_account_ref: optText })
    .transform((o) => clean(o) as Record<string, string>),
  attributeSchema: z.object({
    metal: z.enum(["gold", "silver", "platinum", "palladium"]),
    fine_weight_oz: z.coerce.number().positive().max(10_000_000),
    vault_location: optText,
  }).transform((o) => clean(o) as Record<string, string | number>),
  templates: [{
    key: "precious_metals.allocated_transfer",
    label: "Allocated bullion transfer",
    description: "Bar-list reconciliation, assay/good-delivery status and vault-to-vault title transfer confirmed by the custodian.",
    defaultDepositBps: 0,
    documentChecklist: ["Bar list", "Assay / good-delivery certificates", "Vault holding statement", "Custody transfer confirmation"],
    conditions: withBaseline([
      { code: "inspection.bar_list", title: "Bar list reconciled with vault holding statement", description: "Serial numbers, refiners and fine weights reconciled.", category: "inspection", responsible: "buyer_counsel", required: true, requiresEvidence: true },
      { code: "documentation.good_delivery", title: "Assay / good-delivery status confirmed", description: "Refiner accreditation and assay records reviewed.", category: "documentation", responsible: "buyer_broker", required: true, requiresEvidence: true },
      { code: "legal.custody_transfer", title: "Vault custody transfer instruction lodged", description: "Seller's transfer instruction lodged with the independent vault, effective only on escrow confirmation.", category: "legal", responsible: "seller_counsel", required: true, requiresEvidence: true },
    ]).filter((c) => c.code !== "funding.deposit"),
  }],
};
