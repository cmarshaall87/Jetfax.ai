import "server-only";
import { z } from "zod";
import { ASSET_CLASSES } from "@/core/types";
import { getAssetModule } from "@/modules/assets/registry";
import { withUser } from "../db/pool";
import { fail } from "./result";

export async function listAssets(userId: string) {
  return withUser(userId, async (db) => {
    const r = await db.query(
      `select a.*, o.name as owner_org_name,
              (select count(*) from public.transactions t where t.asset_id = a.id)::int as tx_count
         from public.assets a join public.organizations o on o.id = a.owner_org_id order by a.created_at desc`);
    return r.rows.map((x) => ({ id: x.id as string, name: x.name as string, assetClass: x.asset_class as string, jurisdiction: x.jurisdiction as string,
      identifiers: x.identifiers as Record<string, string>, attributes: x.attributes as Record<string, unknown>, ownerOrgId: x.owner_org_id as string,
      ownerOrgName: x.owner_org_name as string, txCount: x.tx_count as number, createdAt: x.created_at as string }));
  });
}

export async function createAsset(userId: string, input: { organizationId: string; assetClass: string; name: string; jurisdiction: string; identifiers: Record<string, unknown>; attributes: Record<string, unknown> }) {
  const base = z.object({
    organizationId: z.string().uuid(), assetClass: z.enum(ASSET_CLASSES),
    name: z.string().trim().min(2).max(160), jurisdiction: z.string().trim().max(80),
  }).parse(input);
  const assetModule = getAssetModule(base.assetClass);
  // asset-specific validation lives in the asset-class module
  const ids = assetModule.identifierSchema.safeParse(input.identifiers);
  if (!ids.success) fail("VALIDATION", ids.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
  const attrs = assetModule.attributeSchema.safeParse(input.attributes);
  if (!attrs.success) fail("VALIDATION", attrs.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
  return withUser(userId, async (db) => {
    const r = await db.query(
      `insert into public.assets (owner_org_id, asset_class, name, jurisdiction, identifiers, attributes, created_by)
       values ($1,$2,$3,$4,$5,$6,auth.uid()) returning id`,
      [base.organizationId, base.assetClass, base.name, base.jurisdiction, JSON.stringify(ids.data), JSON.stringify(attrs.data)]);
    return r.rows[0].id as string;
  });
}
