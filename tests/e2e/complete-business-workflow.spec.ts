import { pinCurrentLocation } from "./helpers/location";
import { updateOwnerOrderStatus } from "./helpers/order-status";
import {
  mobileForTestAccount,
  fillAccountNames,
  randomTestMobile,
} from "./helpers/accounts";
import { randomUUID } from "node:crypto";

import { PrismaPg } from "@prisma/adapter-pg";
import { expect, test, type Page } from "@playwright/test";

import {
  CatalogStatus,
  DeliveryBatchStatus,
  OrderStatus,
  PrismaClient,
  UserRole,
} from "../../src/generated/prisma/client";
import { hashPassword } from "../../src/lib/auth/password";
import {
  STOCK_TRACKING_ENABLED,
  UNTRACKED_LINE_LIMIT,
} from "../../src/lib/inventory";

const databaseUrl =
  process.env.TEST_DATABASE_URL ??
  "postgresql://postgres:postgres@127.0.0.1:5432/ag_stores_test";
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseUrl }),
});
const suffix = randomUUID();
const shortSuffix = suffix.slice(0, 8);
const password = "WorkflowPassword123!";
const customerEmail = `workflow-customer-${suffix}@example.test`;
const ownerEmail = `workflow-owner-${suffix}@example.test`;
const riderEmail = `workflow-rider-${suffix}@example.test`;
const otherRiderEmail = `workflow-other-rider-${suffix}@example.test`;
const shopName = `Workflow Market ${shortSuffix}`;
const categoryName = `Workflow Category ${shortSuffix}`;
const mainProductName = `Workflow Tea ${shortSuffix}`;
const stockProductName = `Workflow Limited Item ${shortSuffix}`;
const auxiliaryProductName = `Workflow Auxiliary Item ${shortSuffix}`;

const createdOrderIds: string[] = [];
let ownerId = "";
let riderId = "";
let otherRiderId = "";
let customerId = "";
let shopId = "";
let categoryId = "";
let mainProductId = "";
let stockProductId = "";
let auxiliaryProductId = "";
let addressId = "";
let mainOrderId = "";

async function signIn(
  page: Page,
  email: string,
  expectedPath: string,
  accountPassword = password,
) {
  await page.context().clearCookies();
  // Clearing cookies drops the English locale cookie too.
  await page.goto("/en/auth");
  await page
    .locator("#login-identifier")
    .fill(await mobileForTestAccount(email));
  await page
    .locator("form:visible")
    .getByLabel("Password", { exact: true })
    .fill(accountPassword);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(new RegExp(`${expectedPath}$`));
}

async function createDirectOrder(status: OrderStatus, productId?: string) {
  const product = productId ?? auxiliaryProductId;
  const order = await prisma.order.create({
    data: {
      customerId,
      shopId,
      deliveryAddressId: addressId,
      status,
      subtotal: "50.00",
      deliveryFee: "25.00",
      total: "75.00",
      items: {
        create: {
          productId: product,
          quantity: 1,
          unitPrice: "50.00",
        },
      },
    },
  });
  createdOrderIds.push(order.id);
  return order.id;
}

test.describe.serial("complete retail order and delivery workflow", () => {
  test.beforeAll(async () => {
    const passwordHash = await hashPassword(password);
    const [owner, rider, otherRider] = await Promise.all([
      prisma.user.create({
        data: {
          preferredLanguage: "EN",
          firstName: `Workflow Owner ${shortSuffix}`
            .split(/\s+/)
            .slice(0, -1)
            .join(" "),
          lastName: `Workflow Owner ${shortSuffix}`.split(/\s+/).at(-1)!,
          phone: `+9478${String(Math.floor(Math.random() * 10000000)).padStart(7, "0")}`,
          name: `Workflow Owner ${shortSuffix}`,
          email: ownerEmail,
          passwordHash,
          role: UserRole.SHOP_OWNER,
        },
      }),
      prisma.user.create({
        data: {
          preferredLanguage: "EN",
          firstName: `Workflow Rider ${shortSuffix}`
            .split(/\s+/)
            .slice(0, -1)
            .join(" "),
          lastName: `Workflow Rider ${shortSuffix}`.split(/\s+/).at(-1)!,
          phone: `+9478${String(Math.floor(Math.random() * 10000000)).padStart(7, "0")}`,
          name: `Workflow Rider ${shortSuffix}`,
          email: riderEmail,
          passwordHash,
          role: UserRole.DELIVERY_PERSON,
        },
      }),
      prisma.user.create({
        data: {
          preferredLanguage: "EN",
          firstName: `Workflow Other Rider ${shortSuffix}`
            .split(/\s+/)
            .slice(0, -1)
            .join(" "),
          lastName: `Workflow Other Rider ${shortSuffix}`.split(/\s+/).at(-1)!,
          phone: `+9478${String(Math.floor(Math.random() * 10000000)).padStart(7, "0")}`,
          name: `Workflow Other Rider ${shortSuffix}`,
          email: otherRiderEmail,
          passwordHash,
          role: UserRole.DELIVERY_PERSON,
        },
      }),
    ]);
    ownerId = owner.id;
    riderId = rider.id;
    otherRiderId = otherRider.id;

    const shop = await prisma.shop.create({
      data: {
        ownerId,
        name: shopName,
        address: "100 Workflow Road, Colombo",
        latitude: "6.927079",
        longitude: "79.861244",
        phone: `+9411${suffix.replace(/\D/g, "").padEnd(8, "7").slice(0, 8)}`,
        isOpen: true,
        minimumOrderAmount: "0.00",
        deliveryFee: "25.00",
        maximumDeliveryRadiusKm: "100.00",
      },
    });
    shopId = shop.id;
    await prisma.user.updateMany({
      where: { id: { in: [riderId, otherRiderId] } },
      data: { assignedShopId: shopId },
    });

    const category = await prisma.category.create({
      data: {
        shopId,
        nameEn: categoryName,
        nameSi: "පරීක්ෂණ කාණ්ඩය",
        status: CatalogStatus.ACTIVE,
      },
    });
    categoryId = category.id;
    const [mainProduct, stockProduct, auxiliaryProduct] = await Promise.all([
      prisma.product.create({
        data: {
          shopId,
          categoryId,
          nameEn: mainProductName,
          descriptionEn: "Isolated full-workflow product",
          price: "123.00",
          stockQuantity: 100,
          isAvailable: true,
        },
      }),
      prisma.product.create({
        data: {
          shopId,
          categoryId,
          nameEn: stockProductName,
          price: "10.00",
          stockQuantity: 1,
          isAvailable: true,
        },
      }),
      prisma.product.create({
        data: {
          shopId,
          categoryId,
          nameEn: auxiliaryProductName,
          price: "50.00",
          stockQuantity: 100,
          isAvailable: true,
        },
      }),
    ]);
    mainProductId = mainProduct.id;
    stockProductId = stockProduct.id;
    auxiliaryProductId = auxiliaryProduct.id;
  });

  test.afterAll(async () => {
    const assignments = await prisma.deliveryBatchOrder.findMany({
      where: { orderId: { in: createdOrderIds } },
      select: { batchId: true },
    });
    const batchIds = [...new Set(assignments.map(({ batchId }) => batchId))];

    await prisma.notification.deleteMany({
      where: { orderId: { in: createdOrderIds } },
    });
    await prisma.orderStatusHistory.deleteMany({
      where: { orderId: { in: createdOrderIds } },
    });
    await prisma.deliveryBatchOrder.deleteMany({
      where: { orderId: { in: createdOrderIds } },
    });
    if (batchIds.length > 0) {
      await prisma.deliveryBatch.deleteMany({
        where: { id: { in: batchIds } },
      });
    }
    await prisma.orderItem.deleteMany({
      where: { orderId: { in: createdOrderIds } },
    });
    await prisma.order.deleteMany({
      where: { id: { in: createdOrderIds } },
    });
    await prisma.auditLog.deleteMany({
      where: {
        OR: [
          { actorId: { in: [ownerId, riderId, otherRiderId].filter(Boolean) } },
          { entityId: { in: createdOrderIds } },
        ],
      },
    });
    if (addressId) {
      await prisma.customerAddress.deleteMany({ where: { id: addressId } });
    }
    if (customerId) {
      await prisma.authSession.deleteMany({ where: { userId: customerId } });
      await prisma.user.deleteMany({ where: { id: customerId } });
    }
    await prisma.product.deleteMany({
      where: {
        id: {
          in: [mainProductId, stockProductId, auxiliaryProductId].filter(
            Boolean,
          ),
        },
      },
    });
    if (categoryId) {
      await prisma.category.deleteMany({ where: { id: categoryId } });
    }
    await prisma.authSession.deleteMany({
      where: {
        userId: { in: [ownerId, riderId, otherRiderId].filter(Boolean) },
      },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [riderId, otherRiderId].filter(Boolean) } },
    });
    if (shopId) await prisma.shop.deleteMany({ where: { id: shopId } });
    if (ownerId) await prisma.user.deleteMany({ where: { id: ownerId } });
    await prisma.$disconnect();
  });

  test("customer, owner, rider, and customer complete the full workflow", async ({
    page,
  }) => {
    await page.goto("/auth?mode=register");
    await fillAccountNames(page, "Workflow Customer");
    await page.locator("#register-phone").fill(randomTestMobile());
    await page.getByLabel("Email").fill(customerEmail);
    await page
      .locator("form:visible")
      .getByLabel("Password", { exact: true })
      .fill(password);
    await page
      .locator("form:visible")
      .getByRole("button", { name: "Register", exact: true })
      .click();
    await expect(page).toHaveURL(/\/home$/);
    await page.locator('[data-slot="sidebar-footer"] button').click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();

    await signIn(page, customerEmail, "/home");
    const customer = await prisma.user.findUniqueOrThrow({
      where: { email: customerEmail },
    });
    customerId = customer.id;

    await page.goto("/account/addresses");
    await page.getByLabel("Label").fill("Workflow Home");
    await page
      .getByLabel("Address", { exact: true })
      .fill("101 Workflow Customer Lane, Colombo");
    await pinCurrentLocation(page, 6.9271, 79.8613);
    await page
      .getByRole("checkbox", { name: "Use as default address" })
      .check();
    await page.getByRole("button", { name: "Add address" }).click();
    await expect(page.getByText("101 Workflow Customer Lane")).toBeVisible();
    addressId = (
      await prisma.customerAddress.findFirstOrThrow({
        where: { customerId, label: "Workflow Home" },
      })
    ).id;

    await page.goto("/products");
    await page.getByLabel("Search products").fill(mainProductName);
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await expect
      .poll(() => new URL(page.url()).searchParams.get("search"))
      .toBe(mainProductName);
    const productCard = page
      .getByTestId("product-card")
      .filter({ hasText: mainProductName });
    await expect(productCard).toBeVisible();
    await productCard
      .getByRole("link", { name: mainProductName, exact: true })
      .click();
    // Product details open in a dialog over the catalogue.
    await expect(
      page.getByRole("dialog", { name: mainProductName }),
    ).toBeVisible();
    await page.goto("/products");
    await page.getByLabel("Search products").fill(mainProductName);
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await expect
      .poll(() => new URL(page.url()).searchParams.get("search"))
      .toBe(mainProductName);
    await page
      .getByTestId("product-card")
      .filter({ hasText: mainProductName })
      .getByRole("button", { name: `Add ${mainProductName} to cart` })
      .click();

    await page.goto("/cart");
    await expect(page.getByText(mainProductName)).toBeVisible();
    await page.getByRole("link", { name: "Proceed to checkout" }).click();
    await page.getByRole("radio", { name: "Workflow Home" }).check();
    await expect(page.getByTestId("checkout-subtotal")).toHaveText(
      "LKR 123.00",
    );
    await expect(page.getByTestId("checkout-total")).toHaveText("LKR 148.00");
    await page
      .getByRole("button", { name: "Confirm Cash on Delivery order" })
      .click();
    await expect(page).toHaveURL(/\/orders\/[0-9a-f-]+$/);
    mainOrderId = page.url().split("/").at(-1) ?? "";
    createdOrderIds.push(mainOrderId);
    await expect(
      page.getByRole("heading", { name: "Thank you for your order" }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Track this order" }).click();
    await expect(page.getByTestId("customer-order-status")).toHaveText(
      "Placed",
    );

    await signIn(page, ownerEmail, "/owner");
    await page.goto(`/owner/orders?orderNumber=${mainOrderId}`);
    const ownerOrderCard = page
      .getByTestId("owner-order-card")
      .filter({ hasText: mainOrderId });
    await expect(ownerOrderCard).toBeVisible();
    await ownerOrderCard.getByRole("link", { name: "View order" }).click();
    await updateOwnerOrderStatus(page, "Confirmed");
    await expect(
      page.getByText("Confirmed", { exact: true }).first(),
    ).toBeVisible();
    await updateOwnerOrderStatus(page, "Preparing");
    await expect(
      page.getByText("Preparing", { exact: true }).first(),
    ).toBeVisible();
    await updateOwnerOrderStatus(page, "Ready for delivery");
    await expect(
      page.getByText("Ready for delivery", { exact: true }).first(),
    ).toBeVisible();

    await signIn(page, riderEmail, "/delivery");
    await page.goto("/delivery/orders");
    await expect(page.getByText(mainOrderId, { exact: true })).toBeVisible();
    await page
      .getByRole("checkbox", { name: `Select order ${mainOrderId}` })
      .check();
    await page.getByRole("button", { name: "Create delivery batch" }).click();
    await expect(page.getByText(/created with 1 order\./)).toBeVisible();
    const assignment = await prisma.deliveryBatchOrder.findUniqueOrThrow({
      where: { orderId: mainOrderId },
    });
    await page.goto(`/delivery/batches/${assignment.batchId}`);
    await page.getByRole("button", { name: "Start delivery" }).click();
    await expect(page.getByText("In progress", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Mark delivered" }).click();
    await expect(page.getByText("Completed", { exact: true })).toBeVisible();

    await signIn(page, customerEmail, "/home");
    await page.goto(`/account/orders/${mainOrderId}`);
    await expect(page.getByTestId("customer-order-status")).toHaveText(
      "Delivered",
    );
    await expect(page.getByText(mainProductName)).toBeVisible();

    await signIn(page, ownerEmail, "/owner");
    await page.goto(`/owner/orders/${mainOrderId}`);
    await expect(
      page.getByText("Delivered", { exact: true }).first(),
    ).toBeVisible();
  });

  test("rejects invalid login and unauthorized role access", async ({
    page,
  }) => {
    await page.context().clearCookies();
    await page.goto("/en/auth");
    await page
      .locator("#login-identifier")
      .fill(await mobileForTestAccount(customerEmail));
    await page
      .locator("form:visible")
      .getByLabel("Password", { exact: true })
      .fill("DefinitelyWrong123!");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(
      page.getByText("Invalid mobile number or password.", { exact: true }),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/auth$/);

    await signIn(page, customerEmail, "/home");
    const apiStatus = await page.evaluate(async () =>
      fetch("/api/owner/orders").then((response) => response.status),
    );
    expect(apiStatus).toBe(403);
    await page.goto("/owner/orders");
    await expect(page).toHaveURL(/\/forbidden$/);
  });

  test("rejects too large a quantity and checkout from a closed shop", async ({
    page,
  }) => {
    await signIn(page, customerEmail, "/home");
    // With stock tracking on, the limit is the product's stock of 1; with it
    // off, the fixed per-order limit.
    const insufficient = await page.evaluate(
      async ({ deliveryAddressId, productId, quantity }) => {
        const response = await fetch("/api/checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            deliveryAddressId,
            items: [{ productId, quantity }],
          }),
        });
        return { status: response.status, body: await response.json() };
      },
      {
        deliveryAddressId: addressId,
        productId: stockProductId,
        quantity: STOCK_TRACKING_ENABLED ? 2 : UNTRACKED_LINE_LIMIT + 1,
      },
    );
    expect(insufficient.status).toBe(409);
    expect(insufficient.body.error.code).toBe(
      STOCK_TRACKING_ENABLED ? "INSUFFICIENT_STOCK" : "INVALID_QUANTITY",
    );
    const stock = await prisma.product.findUniqueOrThrow({
      where: { id: stockProductId },
    });
    expect(Number(stock.stockQuantity)).toBe(1);

    await prisma.shop.update({
      where: { id: shopId },
      data: { isOpen: false },
    });
    const closed = await page.evaluate(
      async ({ deliveryAddressId, productId }) => {
        const response = await fetch("/api/checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            deliveryAddressId,
            items: [{ productId, quantity: 1 }],
          }),
        });
        return { status: response.status, body: await response.json() };
      },
      { deliveryAddressId: addressId, productId: auxiliaryProductId },
    );
    await prisma.shop.update({ where: { id: shopId }, data: { isOpen: true } });
    expect(closed.status).toBe(409);
    expect(closed.body.error.code).toBe("SHOP_CLOSED");
  });

  test("supports placed cancellation and blocks confirmed cancellation and invalid transitions", async ({
    page,
  }) => {
    const placedOrderId = await createDirectOrder(OrderStatus.PLACED);
    const confirmedOrderId = await createDirectOrder(OrderStatus.CONFIRMED);

    await signIn(page, customerEmail, "/home");
    await page.goto(`/account/orders/${placedOrderId}`);
    await page
      .getByLabel("Cancellation reason (optional)")
      .fill("Workflow cancellation test");
    await page.getByRole("button", { name: "Cancel order" }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Cancel order", exact: true })
      .click();
    await expect(page.getByTestId("customer-order-status")).toHaveText(
      "Cancelled",
    );

    const cancellationStatus = await page.evaluate(async (orderId) => {
      const response = await fetch(`/api/account/orders/${orderId}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      return response.status;
    }, confirmedOrderId);
    expect(cancellationStatus).toBe(409);

    await signIn(page, ownerEmail, "/owner");
    const invalidTransition = await page.evaluate(async (orderId) => {
      const response = await fetch(`/api/owner/orders/${orderId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "DELIVERED" }),
      });
      return response.status;
    }, confirmedOrderId);
    expect(invalidTransition).toBe(409);
    await expect(
      prisma.order.findUniqueOrThrow({ where: { id: confirmedOrderId } }),
    ).resolves.toMatchObject({ status: OrderStatus.CONFIRMED });
  });

  test("prevents duplicate claims and completes a failed delivery", async ({
    page,
  }) => {
    const assignedOrderId = await createDirectOrder(OrderStatus.ASSIGNED);
    const existingBatch = await prisma.deliveryBatch.create({
      data: {
        deliveryPersonId: otherRiderId,
        orders: { create: { orderId: assignedOrderId, sequence: 1 } },
      },
    });
    const failedOrderId = await createDirectOrder(
      OrderStatus.READY_FOR_DELIVERY,
    );

    await signIn(page, riderEmail, "/delivery");
    const claimAttempt = await page.evaluate(async (orderId) => {
      const response = await fetch("/api/delivery/batches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderIds: [orderId] }),
      });
      return response.status;
    }, assignedOrderId);
    expect(claimAttempt).toBe(409);
    await expect(
      prisma.deliveryBatchOrder.findUniqueOrThrow({
        where: { orderId: assignedOrderId },
      }),
    ).resolves.toMatchObject({ batchId: existingBatch.id });

    await page.goto("/delivery/orders");
    await page
      .getByRole("checkbox", { name: `Select order ${failedOrderId}` })
      .check();
    await page.getByRole("button", { name: "Create delivery batch" }).click();
    await expect(page.getByText(/created with 1 order\./)).toBeVisible();
    const failedAssignment = await prisma.deliveryBatchOrder.findUniqueOrThrow({
      where: { orderId: failedOrderId },
    });
    await page.goto(`/delivery/batches/${failedAssignment.batchId}`);
    await page.getByRole("button", { name: "Start delivery" }).click();
    await expect(page.getByText("In progress", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Mark failed" }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Mark failed", exact: true })
      .click();
    await expect(page.getByText("Completed", { exact: true })).toBeVisible();
    await expect(
      prisma.order.findUniqueOrThrow({ where: { id: failedOrderId } }),
    ).resolves.toMatchObject({ status: OrderStatus.FAILED_DELIVERY });
    await expect(
      prisma.deliveryBatch.findUniqueOrThrow({
        where: { id: failedAssignment.batchId },
      }),
    ).resolves.toMatchObject({ status: DeliveryBatchStatus.COMPLETED });
  });
});
