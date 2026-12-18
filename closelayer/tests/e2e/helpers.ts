import { expect, type Page } from "@playwright/test";

export const PASSWORD = "CloseLayer-Demo-2026";
export const PERSONA = {
  buyer: "amelia.tan@meridian-straits.example",
  viewer: "daniel.koh@meridian-straits.example",
  seller: "henrik.valdane@valdane-marine.example",
  buyerCounsel: "rachel.whitfield@tan-whitfield.example",
  outsider: "oscar.lindgren@corvid-ridge.example",
};
export const AUR = "d0000000-0000-4000-8000-000000000001";
export const ALT = "d0000000-0000-4000-8000-000000000002";

export async function login(page: Page, email: string, password = PASSWORD) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/app(\/|$)/);
  await expect(page.getByText("Prototype — simulation mode.").first()).toBeVisible();
}
