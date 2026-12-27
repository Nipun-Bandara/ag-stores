import { expect, test, type Page } from "@playwright/test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client";
import { hashPassword } from "../../src/lib/auth/password";
import { mobileForTestAccount, randomTestMobile } from "./helpers/accounts";

test.use({ reducedMotion: "reduce", colorScheme: "light" });

async function checkLayout(page: Page, route: string) {
  for (const locale of ["en", "si"]) {
    await page.goto(`/${locale}/${route}`);
    await expect(page).toHaveURL(new RegExp(`/${locale}/${route}$`));
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page.locator("main h1").first()).toBeAttached();
    const toggle = page.locator("header button:has(.lucide-sun)").first();
    for (const theme of ["light", "dark"]) {
      if (
        !(await page
          .locator("html")
          .evaluate((el, mode) => el.classList.contains(mode), theme))
      ) {
        await toggle.click();
      }
      await expect(page.locator("html")).toHaveClass(new RegExp(theme));
      await expect(
        toggle.locator(theme === "dark" ? ".lucide-moon" : ".lucide-sun"),
      ).toBeVisible();
      for (const width of [320, 390, 768, 1440]) {
        await page.setViewportSize({ width, height: 844 });
        await expect(page.getByTestId("mobile-bottom-nav")).toBeVisible({
          visible: width < 768,
        });
        await expect(
          page.locator('[data-slot="sidebar-container"]'),
        ).toBeVisible({ visible: width >= 768 });
        const overflow = await page.evaluate(
          () =>
            Math.max(
              document.body.scrollWidth,
              document.documentElement.scrollWidth,
            ) - window.innerWidth,
        );
        expect
          .soft(overflow, `${locale} ${route} ${theme} ${width}`)
          .toBeLessThanOrEqual(0);
        for (const table of await page
          .locator('[data-responsive="true"]')
          .all()) {
          expect
            .soft(
              await table.evaluate((el) => el.scrollWidth - el.clientWidth),
              route,
            )
            .toBeLessThanOrEqual(1);
        }
      }
    }
  }
}

test("theme follows keyboard selection over system preference and persists", async ({
  page,
}) => {
  await page.goto("/en/products");
  const toggle = page.getByRole("button", { name: "Toggle theme" });
  const background = () =>
    page.locator("body").evaluate((el) => getComputedStyle(el).backgroundColor);
  const light = await background();
  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(toggle.locator(".lucide-moon")).toBeVisible();
  await expect(toggle.locator(".lucide-sun")).toBeHidden();
  expect(await background()).not.toBe(light);
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await toggle.click();
  await expect(page.locator("html")).toHaveClass(/light/);
  expect(await background()).toBe(light);
});

test("guest search, clear, cart persistence and checkout sign-in", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/home");
  await page.getByRole("searchbox").fill("Ceylon");
  await page.getByRole("searchbox").press("Enter");
  await expect(page.getByTestId("product-card")).toHaveCount(1);
  await page.getByRole("searchbox").fill("no-matching-stock-999999");
  await page.getByRole("searchbox").press("Enter");
  await expect(
    page.getByText("Try another category or search term."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await expect(page.getByRole("searchbox")).toHaveValue("");
  await page.getByRole("button", { name: "Add Ceylon Tea to cart" }).click();
  const view = page.getByRole("link", { name: "View cart" });
  await expect(view).toBeVisible();
  await page.reload();
  await expect(view).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const last = await page.getByTestId("product-card").last().boundingBox();
  const bar = await page.locator('[data-slot="cart-bar"]').boundingBox();
  expect(last!.y + last!.height).toBeLessThanOrEqual(bar!.y);
  await view.click();
  await expect(page.getByTestId("cart-subtotal")).toHaveText("LKR 680.00");
  await page.getByRole("link", { name: "Sign in to check out" }).click();
  await page
    .locator("#login-identifier")
    .fill(await mobileForTestAccount("customer@agstores.local"));
  await page.locator("#login-password").fill("ChangeMe123!");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/checkout$/);
  await page.goto("/cart");
  await expect(page.getByTestId("cart-item")).toContainText("Ceylon Tea");
});

test("guest catalogue and home fit both languages and themes", async ({
  page,
}) => {
  test.setTimeout(120000);
  for (const path of ["products", "home"]) await checkLayout(page, path);
});

for (const [role, routes] of Object.entries({
  customer: ["account", "account/orders"],
  owner: ["owner", "owner/orders", "owner/stocks", "owner/reports"],
  admin: ["admin", "admin/users", "admin/audit-logs"],
  delivery: ["delivery", "delivery/orders", "delivery/batches"],
  staff: ["staff/orders", "staff/returns"],
})) {
  test(`${role} workspace fits both languages and themes`, async ({ page }) => {
    test.setTimeout(120000);
    let staffId: string | undefined;
    const db = new PrismaClient({
      adapter: new PrismaPg({
        connectionString:
          process.env.TEST_DATABASE_URL ??
          "postgresql://postgres:postgres@127.0.0.1:5432/ag_stores_test",
      }),
    });
    try {
      const password = "ChangeMe123!";
      const identifier =
        role === "staff"
          ? randomTestMobile()
          : await mobileForTestAccount(role + "@agstores.local");
      if (role === "staff") {
        const shop = await db.shop.findFirstOrThrow({
          where: { owner: { email: "owner@agstores.local" } },
        });
        const staff = await db.user.create({
          data: {
            preferredLanguage: "EN",
            phone: identifier,
            firstName: "Test",
            lastName: "Staff",
            name: "Test Staff",
            assignedShopId: shop.id,
            role: "ORDER_STAFF",
            passwordHash: await hashPassword(password),
          },
        });
        staffId = staff.id;
      }
      const response = await page.request.post("/api/auth/login", {
        data: { identifier, password },
      });
      expect(response.ok()).toBeTruthy();
      for (const route of routes) await checkLayout(page, route);
    } finally {
      if (staffId) {
        await db.authSession.deleteMany({ where: { userId: staffId } });
        await db.user.delete({ where: { id: staffId } });
      }
      await db.$disconnect();
    }
  });
}
