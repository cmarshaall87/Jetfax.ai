import { expect, test } from "@playwright/test";
import { login, PASSWORD, PERSONA } from "./helpers";

// Separate client address so this file's sign-ins have their own rate-limit budget.
test.use({ extraHTTPHeaders: { "x-forwarded-for": "198.51.100.23" } });

const BROKER = "sofia.marchetti@aster-keel.example";

test("one deal, one link: broker starts a closing, buyer joins and sees only their next step", async ({ browser }) => {
  // Broker: under a minute, six fields.
  const brokerCtx = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": "198.51.100.23" } });
  const broker = await brokerCtx.newPage();
  await login(broker, BROKER);
  await broker.goto("/app/transactions/start");
  await broker.locator("#qs-name").fill("2026 Blackfin 40 (fictional)");
  await broker.locator("#qs-price").fill("575000");
  await broker.locator("#qs-buyer").fill(PERSONA.outsider);
  await broker.getByRole("button", { name: "Create closing & invitation links" }).click();
  const linkInput = broker.locator("[data-invite-link]");
  await expect(linkInput).toHaveCount(1);
  const inviteUrl = await linkInput.inputValue();
  expect(inviteUrl).toMatch(/\/app\/invitations\/[0-9a-f-]{36}\?t=[A-Za-z0-9_-]{43}$/);
  await broker.getByRole("link", { name: "Open the closing room" }).click();
  await expect(broker.getByText("Sale of 2026 Blackfin 40 (fictional)").first()).toBeVisible();
  await expect(broker.locator('[data-invitation="pending"]')).toHaveCount(1);
  await expect(broker.locator('[data-step="verified"]')).toBeVisible();
  await brokerCtx.close();

  // Buyer: opens the link while signed out, signs in, lands back on the invitation.
  const buyerCtx = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": "198.51.100.24" } });
  const buyer = await buyerCtx.newPage();
  await buyer.goto(inviteUrl);
  await expect(buyer).toHaveURL(/\/login\?next=/);
  await buyer.getByLabel("Email").fill(PERSONA.outsider);
  await buyer.getByLabel("Password").fill(PASSWORD);
  await buyer.getByRole("button", { name: "Sign in" }).click();
  await expect(buyer.getByRole("heading", { name: "Sale of 2026 Blackfin 40 (fictional)" })).toBeVisible();
  await expect(buyer.getByText("Join as Buyer")).toBeVisible();
  await buyer.getByRole("button", { name: "Accept invitation" }).click();

  // Simple view: their role, their next step, the numbers and the safety rules.
  await expect(buyer.getByText("You are the buyer")).toBeVisible();
  await expect(buyer.getByRole("heading", { name: "Your next step" })).toBeVisible();
  await expect(buyer.locator("[data-next-step]").first()).toBeVisible();
  await expect(buyer.getByText("Your money stays protected")).toBeVisible();
  await expect(buyer.getByText("$575,000.00").first()).toBeVisible();
  await expect(buyer.locator("[data-principal-fee]")).toContainText("paid by the broker");
  await expect(buyer.getByRole("button", { name: /Mark ready|Authorize/ })).toHaveCount(0);

  // The link cannot be reused.
  await buyer.goto(inviteUrl);
  await expect(buyer.getByRole("link", { name: "Open the closing room" })).toBeVisible();
  await buyerCtx.close();
});

test("a tampered invitation link reveals nothing", async ({ page }) => {
  await login(page, PERSONA.seller);
  await page.goto("/app/invitations/00000000-0000-4000-8000-000000000000?t=" + "A".repeat(43));
  await expect(page.getByRole("heading", { name: "This link is not valid" })).toBeVisible();
});
