import { expect, test } from "@playwright/test";
import { ALT, AUR, login, PERSONA } from "./helpers";

test("unauthenticated users are sent to sign-in; bad credentials are rejected", async ({ page }) => {
  await page.goto("/app");
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel("Email").fill(PERSONA.buyer);
  await page.getByLabel("Password").fill("wrong-password-123");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
  // Protected API routes also require a session.
  const res = await page.request.get(`/api/documents/version/00000000-0000-4000-8000-000000000000`, { maxRedirects: 0 });
  expect(res.status()).toBe(307);
  expect(res.headers()["location"]).toMatch(/\/login/);
});

test("buyer counsel works the closing room: satisfies a condition, uploads a document, sees the audit trail", async ({ page }) => {
  await login(page, PERSONA.buyerCounsel);
  await expect(page.getByText("CL-2026-AUR1").first()).toBeVisible();

  await page.goto(`/app/transactions/${AUR}`);
  await expect(page.getByText("M/Y Aurelia Nova").first()).toBeVisible();

  // Condition without evidence requirement: protocol of delivery.
  await page.goto(`/app/transactions/${AUR}/conditions`);
  const row = page.locator('[data-condition="delivery.protocol"]');
  await row.getByRole("button", { name: "Mark satisfied" }).click();
  await expect(row.getByText(/Satisfied by Rachel Whitfield/)).toBeVisible();

  // An evidence-backed condition is visibly blocked.
  await expect(page.locator('[data-condition="title.clear_title"]').getByText(/Blocked:/)).toBeVisible();

  // Upload to the private vault.
  await page.goto(`/app/transactions/${AUR}/documents`);
  await page.locator("#d-title").fill("E2E test memorandum");
  await page.locator("#d-file").setInputFiles({ name: "memo.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n% fictional e2e document\n%%EOF\n") });
  await page.getByRole("button", { name: "Upload to vault" }).click();
  await expect(page.getByText("E2E test memorandum").first()).toBeVisible();

  // A file that only claims to be a PDF is rejected by content sniffing.
  await page.locator("#d-title").fill("Disguised HTML");
  await page.locator("#d-file").setInputFiles({ name: "evil.pdf", mimeType: "application/pdf", buffer: Buffer.from("<html><script>alert(1)</script></html>") });
  await page.getByRole("button", { name: "Upload to vault" }).click();
  await expect(page.getByRole("alert").first()).toBeVisible();

  // Time-limited access: the open link redirects to a short-lived token URL served as an attachment.
  const href = await page.getByRole("link", { name: "Open" }).first().getAttribute("href");
  const redirect = await page.request.get(href!, { maxRedirects: 0 });
  expect(redirect.status()).toBe(303);
  const target = redirect.headers()["location"]!;
  expect(target).toMatch(/token=/);
  const file = await page.request.get(target);
  expect(file.status()).toBe(200);
  expect(file.headers()["content-disposition"]).toMatch(/attachment/);
  expect(file.headers()["cache-control"]).toMatch(/no-store/);

  await page.goto(`/app/transactions/${AUR}/audit`);
  await expect(page.getByText(/condition/i).first()).toBeVisible();
  await page.getByRole("button", { name: "Verify hash chain" }).click();
  await expect(page.getByText(/Hash chain intact across \d+ events/)).toBeVisible();
});

test("outsider cannot reach another organization's transaction or documents", async ({ page }) => {
  await login(page, PERSONA.outsider);
  await expect(page.getByText("CL-2026-ALT7").first()).toBeVisible();
  await expect(page.getByText("CL-2026-AUR1")).toHaveCount(0);

  for (const tab of ["", "/conditions", "/documents", "/funding", "/settlement", "/audit"]) {
    const res = await page.goto(`/app/transactions/${AUR}${tab}`);
    expect(res?.status(), tab).toBe(404);
    await expect(page.getByRole("heading", { name: "Not found" })).toBeVisible();
  }
  // Own transaction still works.
  expect((await page.goto(`/app/transactions/${ALT}`))?.status()).toBe(200);

  // A principal can open a new closing room for its own asset; template conditions are instantiated.
  await page.goto("/app/transactions/new");
  await page.locator("#assetId").selectOption({ index: 0 }); // the outsider's own aircraft
  await page.locator("#templateKey").selectOption("aircraft.pre_owned_sale");
  await page.locator("#title").fill("E2E aircraft purchase (fictional)");
  await page.locator("#currency").selectOption("USD");
  await page.locator("#price").fill("12500000.00");
  await page.getByRole("button", { name: "Create closing room" }).click();
  await page.waitForURL(/\/app\/transactions\/[0-9a-f-]{36}$/);
  await expect(page.getByText("E2E aircraft purchase (fictional)").first()).toBeVisible();
  await page.goto(page.url() + "/conditions");
  await expect(page.locator('[data-condition="buyer.kyb"]')).toBeVisible();
});

test("read-only member sees the room but no action controls", async ({ page }) => {
  await login(page, PERSONA.viewer);
  await page.goto(`/app/transactions/${AUR}/conditions`);
  await expect(page.locator('[data-condition="buyer.kyb"]')).toBeVisible();
  await expect(page.getByRole("button", { name: "Mark satisfied" })).toHaveCount(0);
  await page.goto(`/app/transactions/${AUR}/documents`);
  await expect(page.getByRole("button", { name: "Upload to vault" })).toHaveCount(0);
});

test("seller cannot see the buyer's owner-only proof-of-funds letter", async ({ page }) => {
  await login(page, PERSONA.seller);
  await page.goto(`/app/transactions/${AUR}/documents`);
  await expect(page.getByText(/bill of sale|title/i).first()).toBeVisible();
  await expect(page.getByText(/proof of funds letter/i)).toHaveCount(0);
});
