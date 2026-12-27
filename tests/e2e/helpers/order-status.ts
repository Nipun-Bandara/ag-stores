import { expect, type Page } from "@playwright/test";

export async function updateOwnerOrderStatus(page: Page, label: string) {
  const status = page.getByRole("combobox", { name: "Update order status" });
  await status.click();
  await page.getByRole("option", { name: label, exact: true }).click();
  await page
    .getByRole("button", { name: "Update status", exact: true })
    .click();
  if (label === "Rejected") {
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Reject order", exact: true })
      .click();
  }
  await expect(
    page.getByText("Order status updated.", { exact: true }).last(),
  ).toBeVisible();
  // The page then refreshes with the next choices. Until it does, the menu
  // still shows this status, and opening it would race the refresh.
  await expect(status.filter({ hasText: label })).toHaveCount(0);
}
