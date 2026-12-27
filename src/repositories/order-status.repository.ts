import {
  Prisma,
  type OrderStatus,
  type PrismaClient,
} from "@/generated/prisma/client";
import { withSerializableRetry } from "@/lib/db-transaction";
import {
  type AuditEntry,
  writeAuditLog,
} from "@/repositories/audit-write.repository";
import { createNotifications } from "@/repositories/notification-write.repository";
import type { NotificationCreateRecord } from "@/services/order-notification.service";

const orderTransitionSelect = {
  id: true,
  customerId: true,
  shopId: true,
  status: true,
  packingRequired: true,
  stockReserved: true,
  total: true,
  shop: { select: { ownerId: true, weightDifferenceAllowancePct: true } },
  batchAssignment: {
    select: { batch: { select: { deliveryPersonId: true } } },
  },
  items: {
    select: {
      productId: true,
      quantity: true,
      packedQuantity: true,
      sellingUnit: true,
      contactWeight: true,
      contactAgreedAt: true,
      contactNote: true,
    },
  },
} satisfies Prisma.OrderSelect;

export type OrderTransitionRecord = Prisma.OrderGetPayload<{
  select: typeof orderTransitionSelect;
}>;

export interface OrderStatusTransaction {
  findOrder(orderId: string): Promise<OrderTransitionRecord | null>;
  updateStatus(
    orderId: string,
    expectedStatus: OrderStatus,
    nextStatus: OrderStatus,
    cancellation: { at: Date; reason: string | null } | null,
    finalizePacking: boolean,
  ): Promise<boolean>;
  createHistory(input: {
    orderId: string;
    fromStatus: OrderStatus;
    toStatus: OrderStatus;
    changedById: string;
    note: string | null;
    createdAt: Date;
  }): Promise<{ id: string; createdAt: Date }>;
  restoreStock(
    items: ReadonlyArray<{
      productId: string;
      quantity: number | Prisma.Decimal;
      packedQuantity?: number | Prisma.Decimal | null;
    }>,
  ): Promise<void>;
  findActiveDeliveryPersonIds(shopId: string): Promise<string[]>;
  createNotifications(
    notifications: readonly NotificationCreateRecord[],
  ): Promise<void>;
  writeAudit(entry: AuditEntry): Promise<void>;
}

export interface OrderStatusRepository {
  transaction<T>(
    operation: (transaction: OrderStatusTransaction) => Promise<T>,
  ): Promise<T>;
}

class PrismaOrderStatusTransaction implements OrderStatusTransaction {
  constructor(private readonly prisma: Prisma.TransactionClient) {}

  async findOrder(orderId: string): Promise<OrderTransitionRecord | null> {
    await this.prisma
      .$queryRaw`SELECT "id" FROM "orders" WHERE "id" = ${orderId}::uuid FOR UPDATE`;
    return this.prisma.order.findUnique({
      where: { id: orderId },
      select: orderTransitionSelect,
    });
  }

  async updateStatus(
    orderId: string,
    expectedStatus: OrderStatus,
    nextStatus: OrderStatus,
    cancellation: { at: Date; reason: string | null } | null,
    finalizePacking: boolean,
  ): Promise<boolean> {
    const result = await this.prisma.order.updateMany({
      where: { id: orderId, status: expectedStatus },
      data: {
        status: nextStatus,
        ...(finalizePacking
          ? { packingFinalizedAt: new Date(), packingVersion: { increment: 1 } }
          : {}),
        ...(cancellation
          ? {
              cancelledAt: cancellation.at,
              cancellationReason: cancellation.reason,
            }
          : {}),
      },
    });
    return result.count === 1;
  }

  createHistory(input: {
    orderId: string;
    fromStatus: OrderStatus;
    toStatus: OrderStatus;
    changedById: string;
    note: string | null;
    createdAt: Date;
  }): Promise<{ id: string; createdAt: Date }> {
    return this.prisma.orderStatusHistory.create({
      data: input,
      select: { id: true, createdAt: true },
    });
  }

  async restoreStock(
    items: ReadonlyArray<{
      productId: string;
      quantity: number | Prisma.Decimal;
      packedQuantity?: number | Prisma.Decimal | null;
    }>,
  ): Promise<void> {
    if (items.length === 0) return;
    const rows = items.map(
      (item) => Prisma.sql`(
      ${item.productId}::uuid,
      ${(item.packedQuantity ?? item.quantity).toString()}::numeric
    )`,
    );
    // One round trip restores exact decimal weights and updates timestamps.
    const restored = await this.prisma.$executeRaw(Prisma.sql`
      UPDATE "products" AS product
      SET "stockQuantity" = product."stockQuantity" + restored.quantity,
          "updatedAt" = ${new Date()}
      FROM (
        SELECT id, SUM(quantity) AS quantity
        FROM (VALUES ${Prisma.join(rows)}) AS stock(id, quantity)
        GROUP BY id
      ) AS restored
      WHERE product.id = restored.id
    `);
    if (restored !== new Set(items.map((item) => item.productId)).size) {
      throw new Error("Unable to restore stock for every order item.");
    }
  }

  async findActiveDeliveryPersonIds(shopId: string): Promise<string[]> {
    const users = await this.prisma.user.findMany({
      where: {
        assignedShopId: shopId,
        role: "DELIVERY_PERSON",
        status: "ACTIVE",
      },
      select: { id: true },
    });
    return users.map(({ id }) => id);
  }

  createNotifications(
    notifications: readonly NotificationCreateRecord[],
  ): Promise<void> {
    return createNotifications(this.prisma, notifications);
  }

  async writeAudit(entry: AuditEntry): Promise<void> {
    await writeAuditLog(this.prisma, entry);
  }
}

export class PrismaOrderStatusRepository implements OrderStatusRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async transaction<T>(
    operation: (transaction: OrderStatusTransaction) => Promise<T>,
  ): Promise<T> {
    return withSerializableRetry(() =>
      this.prisma.$transaction(
        (prismaTransaction) =>
          operation(new PrismaOrderStatusTransaction(prismaTransaction)),
        {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
          maxWait: 10_000,
          timeout: 30_000,
        },
      ),
    );
  }
}
