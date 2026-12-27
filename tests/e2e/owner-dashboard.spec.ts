import { mobileForTestAccount } from "./helpers/accounts";
import { expect, test } from "@playwright/test";
import { STOCK_TRACKING_ENABLED } from "../../src/lib/inventory";

test("owner dashboard displays useful shop summary cards", async ({ page }) => {
  await page.goto("/auth");
  await page
    .locator("#login-identifier")
    .fill(await mobileForTestAccount("owner@agstores.local"));
  await page
    .locator("form:visible")
    .getByLabel("Password", { exact: true })
    .fill("ChangeMe123!");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/owner$/);

  for (const label of [
    "Orders today",
    "Pending orders",
    "Preparing",
    "Ready for delivery",
    "Out for delivery",
    "Delivered today",
    "Today's revenue",
    ...(STOCK_TRACKING_ENABLED ? ["Low-stock products"] : []),
  ]) {
    await expect(page.getByText(label, { exact: true }).first()).toBeVisible();
  }
  await expect(
    page.getByTestId("owner-dashboard-metric-revenue-today"),
  ).toContainText(/^Today's revenueLKR \d+\.\d{2}$/);
  // Low-stock warnings exist only while stock tracking is on.
  const lowStock = page.getByRole("heading", { name: "Low-stock products" });
  if (STOCK_TRACKING_ENABLED) await expect(lowStock).toBeVisible();
  else await expect(lowStock).toHaveCount(0);
});
