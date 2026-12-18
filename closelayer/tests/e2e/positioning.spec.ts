import { expect, test } from "@playwright/test";
import { AUR, login, PERSONA } from "./helpers";

test("landing page: fiat-only positioning and FX exposure calculator", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("The trust infrastructure for high-value transactions")).toBeVisible();
  await expect(page.getByRole("heading", { name: "The smarter way to close." })).toBeVisible();
  // Priced for a $100,000 boat
  await expect(page.locator("[data-closing-fee]")).toHaveText("$149.00");
  await page.locator("#cc-price").fill("575000");
  await expect(page.locator("[data-closing-fee]")).toHaveText("$299.00");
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
  await page.goto("/app/integrations");
  await expect(page.getByText("Candidate partners — no confirmed partnerships")).toBeVisible();
  await expect(page.getByText("Ocorian")).toBeVisible();
});
