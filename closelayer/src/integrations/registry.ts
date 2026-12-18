import { mockPayKeeper } from "./mock/escrow";
import { mockEbury } from "./mock/fx";
import { mockSumsub } from "./mock/identity";
import { mockBridge, mockChainalysis, mockCircle, mockDocuSign, mockStripe } from "./mock/other";
import type { IntegrationRegistry, ProviderInfo } from "./types";

const MOCKS: IntegrationRegistry = {
  escrow: mockPayKeeper, payments: mockBridge, stablecoin: mockCircle, identity: mockSumsub,
  blockchainCompliance: mockChainalysis, signatures: mockDocuSign, fx: mockEbury, billing: mockStripe,
};

/** Returns the configured adapters. Only "mock" exists; anything else fails closed. */
export function getIntegrations(): IntegrationRegistry {
  const mode = process.env.INTEGRATIONS_MODE ?? "mock";
  if (mode !== "mock") throw new Error(`INTEGRATIONS_MODE=${mode} is not supported: no production adapters are implemented`);
  return MOCKS;
}

export function listProviders(): ProviderInfo[] {
  return Object.values(getIntegrations());
}
