import type { AssetClass } from "@/core/types";
import { aircraftModule } from "./aircraft";
import { commercialEquipmentModule } from "./commercial-equipment";
import { fineArtModule } from "./fine-art";
import { jewelryModule } from "./jewelry";
import { preciousMetalsModule } from "./precious-metals";
import { realEstateModule } from "./real-estate";
import type { AssetClassModule, TransactionTemplate } from "./types";
import { vehicleModule } from "./vehicle";
import { yachtModule } from "./yacht";

export const ASSET_MODULES: Record<AssetClass, AssetClassModule> = {
  yacht: yachtModule,
  aircraft: aircraftModule,
  real_estate: realEstateModule,
  fine_art: fineArtModule,
  vehicle: vehicleModule,
  commercial_equipment: commercialEquipmentModule,
  precious_metals: preciousMetalsModule,
  jewelry: jewelryModule,
};

export function getAssetModule(key: string): AssetClassModule {
  const m = (ASSET_MODULES as Record<string, AssetClassModule | undefined>)[key];
  if (!m) throw new Error(`unknown asset class ${key}`);
  return m;
}

export function getTemplate(templateKey: string): { module: AssetClassModule; template: TransactionTemplate } {
  for (const assetModule of Object.values(ASSET_MODULES)) {
    const template = assetModule.templates.find((t) => t.key === templateKey);
    if (template) return { module: assetModule, template };
  }
  throw new Error(`unknown template ${templateKey}`);
}
