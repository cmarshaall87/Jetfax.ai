import { expect, test } from "@playwright/test";
import { AUR, login, PERSONA } from "./helpers";

test("landing page: fiat-only positioning and FX exposure calculator", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("The independent closing standard")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Buy safer. Sell smarter. Close easier." })).toBeVisible();
  await expect(page.locator("[data-upfront]")).toHaveText("$0");
  // Priced for a $100,000 boat
  await expect(page.locator("[data-closing-fee]")).toHaveText("$199.00");
  await page.locator("#cc-price").fill("575000");
  await expect(page.locator("[data-closing-fee]")).toHaveText("$299.00");
  // paid from a 10% commission of $57,500 → the broker keeps $57,201
  await expect(page.locator("[data-broker-net]")).toHaveText("$57,201.00");
  await expect(page.getByText("Additional unhedged currency cost")).toBeVisible();
  await expect(page.getByText("$1,125,000.00")).toBeVisible();
  await expect(page.getByText("$24,750,000.00")).toBeVisible();
  await page.locator("#fx-r1").fill("1.05");
  await expect(page.getByText("Unhedged currency saving")).toBeVisible();
  await page.locator("#fx-r1").fill("abc");
  await expect(page.locator("main [aria-live] [role=alert]")).toHaveText(/rates must be positive/);
  // Crypto appears only as something CloseLayer is NOT: no affirmative crypto proposition.
  const body = await page.locator("main").innerText();
  expect(body).not.toMatch(/stablecoin (settlement|payments?|rails)|wallet address|pay (in|with) crypto|on-chain settlement|tokeni[sz]/i);
  await expect(page.getByText("Cryptocurrency or stablecoins")).toBeVisible();
});

test("funding tab: payment-details verification, protection shown as indicative only", async ({ page }) => {
  await login(page, PERSONA.buyer);
  await page.goto(`/app/transactions/${AUR}/funding`);
  await expect(page.getByText("Currency exposure on the balance")).toBeVisible();
  await expect(page.getByText("Not insured unless confirmed in writing")).toBeVisible();
  await expect(page.locator("[data-protection]")).toHaveCount(3);
  await expect(page.getByText("Indicative · not bound")).toHaveCount(3);
  await page.goto(`/app/transactions/${AUR}/conditions`);
  await expect(page.locator('[data-condition="funding.payment_details"]').getByText(/Satisfied by/)).toBeVisible();
  await page.goto(`/app/transactions/${AUR}/settlement`);
  await expect(page.getByText("Broker commissions documented before closing")).toBeVisible();
  // pay-at-closing fee, consented by the buyer's broker and visible to every party
  await expect(page.locator('[data-fee-status="consented"]')).toContainText(/1,999\.00.*Aster & Keel/);
  await expect(page.locator("[data-closing-fee-card]").getByRole("button")).toHaveCount(0); // a principal cannot consent
  await page.goto("/app/integrations");
  await expect(page.getByText("Candidate partners — no confirmed partnerships")).toBeVisible();
  await expect(page.getByText("Ocorian")).toBeVisible();
});

test("internal validation model reproduces the review's base case", async ({ page }) => {
  await login(page, PERSONA.buyer);
  await page.goto("/app/economics");
  await expect(page.locator("[data-stress-result]")).toHaveText("-$23,445");
  await page.locator("#st-initiated").fill("4000");
  await page.locator("#st-completionPct").fill("75");
  await page.locator("#st-feeUsd").fill("399");
  await page.locator("#st-fixedUsd").fill("250000");
  await page.locator("#st-acquisitionUsd").fill("75000");
  await expect(page.locator("[data-stress-result]")).toHaveText("$432,300");
});
