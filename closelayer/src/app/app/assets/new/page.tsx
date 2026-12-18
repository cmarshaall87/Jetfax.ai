import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { ASSET_MODULES } from "@/modules/assets/registry";
import { getActorContext } from "@/server/services/context";
import { AssetForm } from "./asset-form";

export const metadata: Metadata = { title: "Register asset" };

export default async function NewAsset() {
  const ctx = await getActorContext();
  const modules = Object.values(ASSET_MODULES).map((m) => ({ key: m.key, label: m.label, identifierFields: m.identifierFields, attributeFields: m.attributeFields }));
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Asset registry" title="Register an asset" description="Identifiers and attributes are validated by the selected asset-class module. Use fictional identifiers only." />
      <Card><CardContent className="pt-6"><AssetForm orgs={ctx.memberships.filter((m) => m.role !== "viewer").map((m) => ({ id: m.orgId, name: m.orgName }))} modules={modules} /></CardContent></Card>
    </div>
  );
}
