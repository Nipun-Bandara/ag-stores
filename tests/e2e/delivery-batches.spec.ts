import { mobileForTestAccount } from "./helpers/accounts";
import { randomUUID } from "node:crypto";

import { PrismaPg } from "@prisma/adapter-pg";
import { expect, test, type Page } from "@playwright/test";

import {
  DeliveryBatchStatus,
  OrderStatus,
  PrismaClient,
  UserRole,
} from "../../src/generated/prisma/client";
import { hashPassword } from "../../src/lib/auth/password";

const databaseUrl =
  process.env.TEST_DATABASE_URL ??
  "postgresql://postgres:postgres@127.0.0.1:5432/ag_stores_test";
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseUrl }),
});
const suffix = randomUUID();
const orderIds: string[] = [];
const batchIds: string[] = [];
let customerId = "";
let addressId = "";
let otherRiderId = "";
let batchId = "";
let foreignBatchId = "";
let firstOrderId = "";
let secondOrderId = "";

async function signIn(page: Page, email: string) {
  // Unprefixed, so later pages follow the locale cookie set below.
  await page.goto("/auth");
  await page
    .locator("#login-identifier")
    .fill(await mobileForTestAccount(email));
  await page
    .locator("form:visible")
    .getByLabel("Password", { exact: true })
    .fill("ChangeMe123!");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/delivery$/);
  // The seeded rider's saved language is Sinhala; these checks read English.
  await page
    .context()
    .addCookies([
      { name: "ag_stores_locale", value: "en", url: "http://127.0.0.1:3100" },
    ]);
}

test.describe.serial("active delivery batch", () => {
  test.beforeAll(async () => {
    const rider = await prisma.user.findUniqueOrThrow({
      where: { email: "delivery@agstores.local" },
    });
    const shopId = rider.assignedShopId;
    if (!shopId) throw new Error("Seeded rider must have an assigned shop.");
    const digits = suffix.replace(/\D/g, "").padEnd(8, "5").slice(0, 8);
    const [customer, otherRider] = await Promise.all([
      prisma.user.create({
        data: {
          preferredLanguage: "EN",
          firstName: "Batch E2E",
          lastName: "Customer",
          name: "Batch E2E Customer",
          email: `batch-e2e-customer-${suffix}@example.test`,
          phone: `+9470${digits.slice(0, 7)}`,
          passwordHash: "e2e-only-not-used",
          role: UserRole.CUSTOMER,
        },
      }),
      prisma.user.create({
        data: {
          preferredLanguage: "EN",
          firstName: "Other Batch E2E",
          lastName: "Rider",
          assignedShopId: shopId,
          name: "Other Batch E2E Rider",
          email: `batch-e2e-rider-${suffix}@example.test`,
          phone: `+9471${digits.slice(0, 7)}`,
          passwordHash: await hashPassword("ChangeMe123!"),
          role: UserRole.DELIVERY_PERSON,
        },
      }),
    ]);
    customerId = customer.id;
    otherRiderId = otherRider.id;
    const address = await prisma.customerAddress.create({
      data: {
        customerId: customer.id,
        label: "E2E delivery home",
        address: "55 Batch Route, Colombo",
        latitude: "6.920000",
        longitude: "79.860000",
      },
    });
    addressId = address.id;
    const orderData = {
      customerId: customer.id,
      shopId,
      deliveryAddressId: address.id,
      status: OrderStatus.ASSIGNED,
      subtotal: "500.00",
      deliveryFee: "100.00",
      total: "600.00",
    };
    const [first, second, foreign] = await Promise.all([
      prisma.order.create({ data: orderData }),
      prisma.order.create({ data: orderData }),
      prisma.order.create({ data: orderData }),
    ]);
    firstOrderId = first.id;
    secondOrderId = second.id;
    orderIds.push(first.id, second.id, foreign.id);
    const [batch, foreignBatch] = await Promise.all([
      prisma.deliveryBatch.create({
        data: {
          deliveryPersonId: rider.id,
          orders: {
            create: [
              { orderId: first.id, sequence: 1 },
              { orderId: second.id, sequence: 2 },
            ],
          },
        },
      }),
      prisma.deliveryBatch.create({
        data: {
          deliveryPersonId: otherRider.id,
          orders: { create: { orderId: foreign.id, sequence: 1 } },
        },
      }),
    ]);
    batchId = batch.id;
    foreignBatchId = foreignBatch.id;
    batchIds.push(batch.id, foreignBatch.id);
  });

  test.afterAll(async () => {
    await prisma.orderStatusHistory.deleteMany({
      where: { orderId: { in: orderIds } },
    });
    await prisma.deliveryBatchOrder.deleteMany({
      where: { orderId: { in: orderIds } },
    });
    await prisma.deliveryBatch.deleteMany({ where: { id: { in: batchIds } } });
    await prisma.orderItem.deleteMany({ where: { orderId: { in: orderIds } } });
    await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
    if (addressId) {
      await prisma.customerAddress.deleteMany({ where: { id: addressId } });
    }
    if (otherRiderId) {
      await prisma.authSession.deleteMany({ where: { userId: otherRiderId } });
      await prisma.user.deleteMany({ where: { id: otherRiderId } });
    }
    if (customerId) {
      await prisma.user.deleteMany({ where: { id: customerId } });
    }
    await prisma.$disconnect();
  });

  test("rider cannot open another rider's batch", async ({ page }) => {
    await signIn(page, "delivery@agstores.local");
    await page.goto(`/delivery/batches/${foreignBatchId}`);
    // The page streams before the batch lookup ends, so Next.js answers 200
    // with its not-found page and a noindex tag rather than a 404 status.
    await expect(page.getByText("This page could not be found.")).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      /noindex/,
    );
    await expect(page.getByText(foreignBatchId)).toHaveCount(0);
  });

  test("rider reorders, starts, and finishes every delivery", async ({
    page,
  }) => {
    await signIn(page, "delivery@agstores.local");
    await page.goto("/delivery/batches");
    await expect(page.getByText(batchId, { exact: true })).toBeVisible();
    await page.getByText(batchId, { exact: true }).click();
    await expect(
      page.getByText("55 Batch Route, Colombo").first(),
    ).toBeVisible();
    const markers = page.getByRole("list", { name: "Map markers" });
    await expect(
      markers.getByText("Shop", { exact: false }).first(),
    ).toBeVisible();
    await expect(markers.getByText("Stop 1 · Batch E2E")).toBeVisible();
    await expect(markers.getByText("Stop 2 · Batch E2E")).toBeVisible();
    // The map image shows when a map token is configured, else a notice.
    await expect(
      page
        .getByRole("img", {
          name: "Map showing the shop and numbered delivery stops",
        })
        .or(page.getByText(/Map preview is disabled/)),
    ).toBeVisible();

    await page.getByLabel(`Move order ${secondOrderId} up`).click();
    await page.getByRole("button", { name: "Save sequence" }).click();
    await expect(page.getByText(/Delivery sequence saved/)).toBeVisible();
    const reordered = await prisma.deliveryBatchOrder.findMany({
      where: { batchId },
      orderBy: { sequence: "asc" },
    });
    expect(reordered.map(({ orderId }) => orderId)).toEqual([
      secondOrderId,
      firstOrderId,
    ]);

    await page.getByRole("button", { name: "Start delivery" }).click();
    await expect(page.getByText("In progress", { exact: true })).toBeVisible();
    expect(
      await prisma.order.count({
        where: {
          id: { in: [firstOrderId, secondOrderId] },
          status: OrderStatus.OUT_FOR_DELIVERY,
        },
      }),
    ).toBe(2);

    await page.getByRole("button", { name: "Mark delivered" }).first().click();
    await expect(
      page.getByText("Delivered", { exact: true }).first(),
    ).toBeVisible();
    await expect(page.getByText("In progress", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Mark failed" }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Mark failed", exact: true })
      .click();
    await expect(page.getByText("Completed", { exact: true })).toBeVisible();
    const batch = await prisma.deliveryBatch.findUniqueOrThrow({
      where: { id: batchId },
    });
    expect(batch).toMatchObject({
      status: DeliveryBatchStatus.COMPLETED,
      completedAt: expect.any(Date),
    });
    const statuses = await prisma.order.findMany({
      where: { id: { in: [firstOrderId, secondOrderId] } },
      select: { status: true },
    });
    expect(new Set(statuses.map(({ status }) => status))).toEqual(
      new Set([OrderStatus.DELIVERED, OrderStatus.FAILED_DELIVERY]),
    );
  });
});
