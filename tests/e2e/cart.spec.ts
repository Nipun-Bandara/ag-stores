import { mobileForTestAccount } from "./helpers/accounts";
import { expect, test } from "@playwright/test";
import { STOCK_TRACKING_ENABLED } from "../../src/lib/inventory";

test("customer manages a cart and continues to checkout", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/auth");
  await page
    .locator("#login-identifier")
    .fill(await mobileForTestAccount("customer@agstores.local"));
  await page
    .locator("form:visible")
    .getByLabel("Password", { exact: true })
    .fill("ChangeMe123!");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/home$/);

  // Use the browser cookie jar for the production session on localhost.
  const addressStatus = await page.evaluate(async () => {
    const addresses = await fetch("/api/account/addresses");
    if (!addresses.ok || (await addresses.json()).data.length)
      return addresses.status;
    const saved = await fetch("/api/account/addresses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        label: "Home",
        address: "10 Cart Lane",
        latitude: 6.927079,
        longitude: 79.861244,
      }),
    });
    return saved.status;
  });
  expect([200, 201]).toContain(addressStatus);
  await page.goto("/products");
  const rice = page
    .getByTestId("product-card")
    .filter({ hasText: "Red Rice 1kg" });
  await rice.getByRole("button", { name: "Add Red Rice 1kg to cart" }).click();
  await rice.getByRole("button", { name: "Add Red Rice 1kg to cart" }).click();
  await expect(
    page.getByRole("link", { name: "Cart", exact: true }),
  ).toBeVisible();
  await page.goto("/cart", { timeout: 60_000 });

  await expect(page.getByTestId("cart-item")).toHaveCount(1);
  await expect(
    page.getByRole("group", { name: "Quantity for Red Rice 1kg" }),
  ).toContainText("2");
  await expect(page.getByTestId("cart-subtotal")).toHaveText("LKR 840.00");

  await page
    .getByRole("button", { name: "Increase quantity of Red Rice 1kg" })
    .click();
  await expect(page.getByTestId("cart-subtotal")).toHaveText("LKR 1260.00");

  await page.getByRole("link", { name: "Proceed to checkout" }).click();
  await expect(page.getByTestId("checkout-subtotal")).toHaveText(
    "LKR 1260.00",
    { timeout: 30_000 },
  );
  await page.goto("/cart");

  await page.getByRole("button", { name: "Remove Red Rice 1kg" }).click();
  await expect(page.getByText("Your cart is empty")).toBeVisible();

  await page.goto("/products");
  const tea = page
    .getByTestId("product-card")
    .filter({ hasText: "Ceylon Tea" });
  await tea.getByRole("button", { name: "Add Ceylon Tea to cart" }).click();
  await expect(
    page.getByRole("link", { name: "Cart", exact: true }),
  ).toBeVisible();
  await page.goto("/cart", { timeout: 60_000 });
  await page.getByRole("button", { name: "Clear cart" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Clear cart", exact: true })
    .click();
  await expect(page.getByText("Your cart is empty")).toBeVisible();
});

// With stock tracking off, products are sold whatever their stock level.
test(`zero-stock products ${STOCK_TRACKING_ENABLED ? "cannot" : "can"} be added`, async ({
  page,
}) => {
  await page.goto("/auth");
  await page
    .locator("#login-identifier")
    .fill(await mobileForTestAccount("customer@agstores.local"));
  await page
    .locator("form:visible")
    .getByLabel("Password", { exact: true })
    .fill("ChangeMe123!");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/home$/);
  await page.goto("/products");
  const product = page
    .getByTestId("product-card")
    .filter({ hasText: "Coconut Milk" });
  const add = product.getByRole("button", { name: "Add Coconut Milk to cart" });
  if (STOCK_TRACKING_ENABLED) await expect(add).toBeDisabled();
  else await expect(add).toBeEnabled();
});
