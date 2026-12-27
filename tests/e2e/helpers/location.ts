import { expect, type Page } from "@playwright/test";

/**
 * Pins a location in the location picker the way a person does: share the
 * browser's position, then confirm it in the map dialog.
 */
export async function pinCurrentLocation(
  page: Page,
  latitude: number,
  longitude: number,
) {
  await page.context().grantPermissions(["geolocation"]);
  await page.context().setGeolocation({ latitude, longitude });
  await page.getByRole("button", { name: "Use my current location" }).click();
  await page.getByRole("button", { name: "Use this location" }).click();
  await expect(
    page.getByText("Location pinned", { exact: true }).first(),
  ).toBeVisible();
}
