import { describe, expect, it, vi } from "vitest";

import {
  Prisma,
  OrderStatus,
  PreferredLanguage,
  UserRole,
  UserStatus,
} from "@/generated/prisma/client";
import type {
  OrderStatusRepository,
  OrderStatusTransaction,
  OrderTransitionRecord,
} from "@/repositories/order-status.repository";
import {
  OrderStatusServiceError,
  transitionOrderStatus,
} from "@/services/order-status.service";
import type { AuthenticatedUser } from "@/types/auth";

const orderId = "87d9a0e2-8e03-4c30-8377-fb41062017f2";
const customerId = "9965b2c6-6da9-49fd-9b52-655158116faf";
const ownerId = "4a59ce72-4c66-4880-8aeb-7dfaa7e2975f";
const shopId = "5ce3aa64-d571-4337-a06e-58c11b5b3130";

function user(id: string, role: UserRole): AuthenticatedUser {
  return {
    id,
    role,
    name: "Test actor",
    email: "actor@example.test",
    firstName: "Test",
    lastName: "User",
    phone: "+94770000000",
    preferredLanguage: PreferredLanguage.EN,
    status: UserStatus.ACTIVE,
  };
}

function order(
  status: OrderStatus = OrderStatus.PLACED,
): OrderTransitionRecord {
  return {
    id: orderId,
    customerId,
    shopId,
    status,
    packingRequired: false,
    stockReserved: true,
    total: new Prisma.Decimal("200.00"),
    shop: {
      ownerId,
      weightDifferenceAllowancePct: new Prisma.Decimal("10.00"),
    },
    batchAssignment: null,
    items: [
      {
        productId: "4d4fd014-a88d-4b6a-a557-f5822d64299d",
        quantity: new Prisma.Decimal(2),
        packedQuantity: null,
        contactWeight: null,
        contactAgreedAt: null,
        contactNote: null,
        sellingUnit: "UNIT",
      },
    ],
  };
}

function repositoryFor(record: OrderTransitionRecord | null) {
  const transaction = {
    findOrder: vi.fn(async () => record),
    updateStatus: vi.fn(async () => true),
    createHistory: vi.fn(async () => ({
      id: "8a430274-76f0-4999-9f86-a32b37823daf",
      createdAt: new Date("2026-09-28T12:00:00.000Z"),
    })),
    restoreStock: vi.fn(async () => undefined),
    findActiveDeliveryPersonIds: vi.fn(async () => []),
    createNotifications: vi.fn(async () => undefined),
    writeAudit: vi.fn(async () => undefined),
  } satisfies OrderStatusTransaction;
  const repository: OrderStatusRepository = {
    transaction: async (operation) => operation(transaction),
  };
  return { repository, transaction };
}

it("allows assigned order staff to prepare orders and denies other shops and delivery dispatch", async () => {
  const staff = {
    ...user("staff", UserRole.ORDER_STAFF),
    assignedShopId: shopId,
  };
  const allowed = repositoryFor(order());
  await transitionOrderStatus(
    staff,
    orderId,
    OrderStatus.READY_FOR_DELIVERY,
    undefined,
    allowed.repository,
  );
  expect(allowed.transaction.updateStatus).toHaveBeenCalled();
  const wrongShop = repositoryFor(order());
  await expect(
    transitionOrderStatus(
      { ...staff, assignedShopId: "other-shop" },
      orderId,
      OrderStatus.CONFIRMED,
      undefined,
      wrongShop.repository,
    ),
  ).rejects.toMatchObject({ status: 403 });
  expect(wrongShop.transaction.updateStatus).not.toHaveBeenCalled();
  const dispatch = repositoryFor(order(OrderStatus.READY_FOR_DELIVERY));
  await expect(
    transitionOrderStatus(
      staff,
      orderId,
      OrderStatus.ASSIGNED,
      undefined,
      dispatch.repository,
    ),
  ).rejects.toMatchObject({ status: 403 });
  expect(dispatch.transaction.updateStatus).not.toHaveBeenCalled();
});

describe("order status service", () => {
  it("updates status and records timestamped history atomically", async () => {
    const { repository, transaction } = repositoryFor(order());
    const result = await transitionOrderStatus(
      user(ownerId, UserRole.SHOP_OWNER),
      orderId,
      OrderStatus.CONFIRMED,
      "Accepted by shop",
      repository,
    );

    expect(transaction.updateStatus).toHaveBeenCalledWith(
      orderId,
      OrderStatus.PLACED,
      OrderStatus.CONFIRMED,
      null,
      false,
    );
    expect(transaction.createHistory).toHaveBeenCalledWith(
      expect.objectContaining({
        orderId,
        fromStatus: OrderStatus.PLACED,
        toStatus: OrderStatus.CONFIRMED,
        changedById: ownerId,
        note: "Accepted by shop",
        createdAt: expect.any(Date),
      }),
    );
    expect(transaction.restoreStock).not.toHaveBeenCalled();
    expect(result).toEqual({
      orderId,
      previousStatus: OrderStatus.PLACED,
      status: OrderStatus.CONFIRMED,
      changedAt: "2026-09-28T12:00:00.000Z",
    });
  });

  it("restores no stock for an order whose checkout took none", async () => {
    const record = { ...order(), stockReserved: false };
    const { repository, transaction } = repositoryFor(record);

    await transitionOrderStatus(
      user(customerId, UserRole.CUSTOMER),
      orderId,
      OrderStatus.CANCELLED,
      "Ordered by mistake",
      repository,
    );

    expect(transaction.updateStatus).toHaveBeenCalled();
    expect(transaction.restoreStock).not.toHaveBeenCalled();
  });

  it("stores customer cancellation details and restores reserved stock", async () => {
    const record = order();
    const { repository, transaction } = repositoryFor(record);

    const result = await transitionOrderStatus(
      user(customerId, UserRole.CUSTOMER),
      orderId,
      OrderStatus.CANCELLED,
      "  Ordered by mistake  ",
      repository,
    );

    expect(transaction.updateStatus).toHaveBeenCalledWith(
      orderId,
      OrderStatus.PLACED,
      OrderStatus.CANCELLED,
      {
        at: expect.any(Date),
        reason: "Ordered by mistake",
      },
      false,
    );
    expect(transaction.restoreStock).toHaveBeenCalledWith(record.items);
    expect(transaction.createHistory).toHaveBeenCalledWith(
      expect.objectContaining({
        orderId,
        fromStatus: OrderStatus.PLACED,
        toStatus: OrderStatus.CANCELLED,
        changedById: customerId,
        note: "Ordered by mistake",
        createdAt: expect.any(Date),
      }),
    );
    expect(result).toMatchObject({
      orderId,
      previousStatus: OrderStatus.PLACED,
      status: OrderStatus.CANCELLED,
      cancelledAt: expect.any(String),
      cancellationReason: "Ordered by mistake",
    });
  });

  it("rejects an otherwise valid transition by an actor outside the order scope", async () => {
    const { repository, transaction } = repositoryFor(order());

    await expect(
      transitionOrderStatus(
        user("eed7424e-2c92-4b69-adab-ac2688763749", UserRole.SHOP_OWNER),
        orderId,
        OrderStatus.CONFIRMED,
        undefined,
        repository,
      ),
    ).rejects.toMatchObject<Partial<OrderStatusServiceError>>({
      code: "ORDER_ACCESS_DENIED",
      status: 403,
    });
    expect(transaction.updateStatus).not.toHaveBeenCalled();
    expect(transaction.createHistory).not.toHaveBeenCalled();
  });

  it("rejects a valid transition when the actor role is not authorized", async () => {
    const { repository, transaction } = repositoryFor(order());

    await expect(
      transitionOrderStatus(
        user(customerId, UserRole.CUSTOMER),
        orderId,
        OrderStatus.CONFIRMED,
        undefined,
        repository,
      ),
    ).rejects.toMatchObject<Partial<OrderStatusServiceError>>({
      code: "UNAUTHORIZED_ORDER_TRANSITION",
      status: 403,
    });
    expect(transaction.updateStatus).not.toHaveBeenCalled();
    expect(transaction.createHistory).not.toHaveBeenCalled();
  });

  it("rejects an invalid lifecycle transition", async () => {
    const { repository, transaction } = repositoryFor(
      order(OrderStatus.DELIVERED),
    );

    await expect(
      transitionOrderStatus(
        user(ownerId, UserRole.SHOP_OWNER),
        orderId,
        OrderStatus.PREPARING,
        undefined,
        repository,
      ),
    ).rejects.toMatchObject<Partial<OrderStatusServiceError>>({
      code: "INVALID_ORDER_TRANSITION",
      status: 409,
    });
    expect(transaction.updateStatus).not.toHaveBeenCalled();
    expect(transaction.createHistory).not.toHaveBeenCalled();
  });

  it("returns not found without attempting a write", async () => {
    const { repository, transaction } = repositoryFor(null);

    await expect(
      transitionOrderStatus(
        user(ownerId, UserRole.SHOP_OWNER),
        orderId,
        OrderStatus.CONFIRMED,
        undefined,
        repository,
      ),
    ).rejects.toMatchObject<Partial<OrderStatusServiceError>>({
      code: "ORDER_NOT_FOUND",
      status: 404,
    });
    expect(transaction.updateStatus).not.toHaveBeenCalled();
    expect(transaction.createHistory).not.toHaveBeenCalled();
  });

  it("rejects a concurrent status change without writing history", async () => {
    const { repository, transaction } = repositoryFor(order());
    transaction.updateStatus.mockResolvedValue(false);

    await expect(
      transitionOrderStatus(
        user(ownerId, UserRole.SHOP_OWNER),
        orderId,
        OrderStatus.CONFIRMED,
        undefined,
        repository,
      ),
    ).rejects.toMatchObject<Partial<OrderStatusServiceError>>({
      code: "ORDER_CHANGED",
      status: 409,
    });
    expect(transaction.createHistory).not.toHaveBeenCalled();
  });
});

it.each([OrderStatus.PLACED, OrderStatus.CONFIRMED])(
  "allows an owner to jump from %s directly to ready with one actual history event",
  async (status) => {
    const { repository, transaction } = repositoryFor(order(status));
    const result = await transitionOrderStatus(
      user(ownerId, UserRole.SHOP_OWNER),
      orderId,
      OrderStatus.READY_FOR_DELIVERY,
      undefined,
      repository,
    );
    expect(result.status).toBe(OrderStatus.READY_FOR_DELIVERY);
    expect(transaction.updateStatus).toHaveBeenCalledWith(
      orderId,
      status,
      OrderStatus.READY_FOR_DELIVERY,
      null,
      false,
    );
    expect(transaction.createHistory).toHaveBeenCalledTimes(1);
    expect(transaction.createHistory).toHaveBeenCalledWith(
      expect.objectContaining({
        fromStatus: status,
        toStatus: OrderStatus.READY_FOR_DELIVERY,
      }),
    );
    expect(transaction.restoreStock).not.toHaveBeenCalled();
  },
);

it("does not let a direct ready transition bypass packed-weight checks", async () => {
  const record = order();
  record.packingRequired = true;
  record.items[0]!.sellingUnit = "KG";
  const { repository, transaction } = repositoryFor(record);
  await expect(
    transitionOrderStatus(
      user(ownerId, UserRole.SHOP_OWNER),
      orderId,
      OrderStatus.READY_FOR_DELIVERY,
      undefined,
      repository,
    ),
  ).rejects.toMatchObject({ code: "PACKING_INCOMPLETE" });
  expect(transaction.updateStatus).not.toHaveBeenCalled();
});

it("does not let a direct ready transition bypass agreement for a weight outside the allowance", async () => {
  const record = order(OrderStatus.CONFIRMED);
  record.packingRequired = true;
  record.items[0]!.sellingUnit = "KG";
  record.items[0]!.packedQuantity = new Prisma.Decimal(3);
  const { repository, transaction } = repositoryFor(record);
  await expect(
    transitionOrderStatus(
      user(ownerId, UserRole.SHOP_OWNER),
      orderId,
      OrderStatus.READY_FOR_DELIVERY,
      undefined,
      repository,
    ),
  ).rejects.toMatchObject({ code: "CUSTOMER_CONTACT_REQUIRED" });
  expect(transaction.updateStatus).not.toHaveBeenCalled();
});
