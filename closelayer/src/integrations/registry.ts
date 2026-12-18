import { mockPayKeeper } from "./mock/escrow";
import { mockEbury } from "./mock/fx";
import { mockSumsub } from "./mock/identity";
import { mockBrokerageConnector, mockDocuSign, mockMarsh, mockStripe } from "./mock/other";
import type { IntegrationRegistry, ProviderInfo } from "./types";

const MOCKS: IntegrationRegistry = {
  escrow: mockPayKeeper, fx: mockEbury, protection: mockMarsh, identity: mockSumsub,
  signatures: mockDocuSign, brokerageSystems: mockBrokerageConnector, billing: mockStripe,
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
