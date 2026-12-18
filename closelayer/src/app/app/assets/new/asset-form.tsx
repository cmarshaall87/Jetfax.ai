"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/app/action-form";
import { Input, Label, Select } from "@/components/ui/input";
import type { FieldSpec } from "@/modules/assets/types";
import { createAssetAction } from "../../actions";

type ModuleView = { key: string; label: string; identifierFields: FieldSpec[]; attributeFields: FieldSpec[] };

export function AssetForm({ orgs, modules }: { orgs: { id: string; name: string }[]; modules: ModuleView[] }) {
  const [cls, setCls] = useState(modules[0]?.key ?? "yacht");
  const m = modules.find((x) => x.key === cls)!;
  const field = (prefix: string, f: FieldSpec) => (
    <div key={prefix + f.name} className="space-y-1">
      <Label htmlFor={prefix + f.name}>{f.label}{f.required && " *"}</Label>
      <Input id={prefix + f.name} name={prefix + f.name} required={f.required} placeholder={f.placeholder} inputMode={f.type === "number" ? "numeric" : undefined} />
    </div>
  );
  return (
    <ActionForm action={createAssetAction} className="grid gap-4 md:grid-cols-2">
      <div className="space-y-1"><Label htmlFor="organizationId">Owning organization</Label>
        <Select id="organizationId" name="organizationId" required>{orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</Select></div>
      <div className="space-y-1"><Label htmlFor="assetClass">Asset class</Label>
        <Select id="assetClass" name="assetClass" value={cls} onChange={(e) => setCls(e.target.value)}>{modules.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</Select></div>
      <div className="space-y-1"><Label htmlFor="name">Name</Label><Input id="name" name="name" required minLength={2} maxLength={160} /></div>
      <div className="space-y-1"><Label htmlFor="jurisdiction">Jurisdiction / flag</Label><Input id="jurisdiction" name="jurisdiction" maxLength={80} /></div>
      <p className="eyebrow md:col-span-2">Identifiers</p>
      {m.identifierFields.map((f) => field("id_", f))}
      <p className="eyebrow md:col-span-2">Attributes</p>
      {m.attributeFields.map((f) => field("attr_", f))}
      <div className="md:col-span-2"><SubmitButton size="lg">Register asset</SubmitButton></div>
    </ActionForm>
  );
}
