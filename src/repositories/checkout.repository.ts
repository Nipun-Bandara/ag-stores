import {
  quantityValid,
  SellingSetupError,
  type SellingUnit,
} from "@/lib/quantity";
import {
  CatalogStatus,
  Prisma,
  type PrismaClient,
} from "@/generated/prisma/client";
import { withSerializableRetry } from "@/lib/db-transaction";
import { createNotifications } from "@/repositories/notification-write.repository";
import type { NotificationCreateRecord } from "@/services/order-notification.service";
import { STOCK_TRACKING_ENABLED } from "@/lib/inventory";

const reservedProductSelect = {
  id: true,
  shopId: true,
  nameEn: true,
  price: true,
  discountTiers: {
    orderBy: { position: "asc" as const },
    select: { minimumQuantity: true, discountAmount: true },
  },
  sellingUnit: true,
  minimumOrderQuantity: true,
  orderingIncrement: true,
  stockQuantity: true,
  isAvailable: true,
  category: { select: { status: true } },
  shop: { select: { isActive: true } },
} satisfies Prisma.ProductSelect;

const orderConfirmationSelect = {
  id: true,
  customerId: true,
  status: true,
  paymentMethod: true,
  subtotal: true,
  deliveryFee: true,
  total: true,
  estimatedSubtotal: true,
  estimatedTotal: true,
  packingRequired: true,
  packingFinalizedAt: true,
  customerNote: true,
  createdAt: true,
  shop: { select: { name: true } },
  deliveryAddress: {
    select: { label: true, address: true },
  },
  items: {
    orderBy: { id: "asc" as const },
    select: {
      productId: true,
      quantity: true,
      sellingUnit: true,
      unitPrice: true,
      regularPrice: true,
      appliedDiscount: true,
      packedQuantity: true,
      product: { select: { nameEn: true, nameSi: true } },
    },
  },
} satisfies Prisma.OrderSelect;

export type ReservedProductRecord = Prisma.ProductGetPayload<{
  select: typeof reservedProductSelect;
}>;

export type OrderConfirmationRecord = Prisma.OrderGetPayload<{
  select: typeof orderConfirmationSelect;
}>;

export interface CheckoutAddressRecord {
  id: string;
  latitude: Prisma.Decimal;
  longitude: Prisma.Decimal;
}

export interface ShopCheckoutSettingsRecord {
  id: string;
  ownerId: string;
  latitude: Prisma.Decimal;
  longitude: Prisma.Decimal;
  isOpen: boolean;
  isActive: boolean;
  minimumOrderAmount: Prisma.Decimal;
  deliveryFee: Prisma.Decimal;
  maximumDeliveryRadiusKm: Prisma.Decimal;
}

export interface CheckoutOrderData {
  customerId: string;
  idempotencyKey?: string | null;
  shopId: string;
  deliveryAddressId: string;
  subtotal: string;
  deliveryFee: string;
  total: string;
  customerNote: string | null;
  items: Array<{
    productId: string;
    quantity: number;
    unitPrice: string;
    regularPrice: string;
    appliedDiscount: string;
    sellingUnit: SellingUnit;
  }>;
}

export interface CheckoutTransaction {
  findOwnedAddress(
    customerId: string,
    addressId: string,
  ): Promise<CheckoutAddressRecord | null>;
  findShopSettings(shopId: string): Promise<ShopCheckoutSettingsRecord | null>;
  reserveProduct(
    productId: string,
    quantity: number,
  ): Promise<ReservedProductRecord | null>;
  findProduct(productId: string): Promise<ReservedProductRecord | null>;
  findOrderByIdempotencyKey(
    customerId: string,
    idempotencyKey: string,
  ): Promise<OrderConfirmationRecord | null>;
  createOrder(data: CheckoutOrderData): Promise<OrderConfirmationRecord>;
  createNotifications(
    notifications: readonly NotificationCreateRecord[],
  ): Promise<void>;
}

export interface CheckoutRepository {
  transaction<T>(
    operation: (transaction: CheckoutTransaction) => Promise<T>,
  ): Promise<T>;
  findOrderForCustomer(
    customerId: string,
    orderId: string,
  ): Promise<OrderConfirmationRecord | null>;
  findOrderByIdempotencyKey(
    customerId: string,
    idempotencyKey: string,
  ): Promise<OrderConfirmationRecord | null>;
}

class PrismaCheckoutTransaction implements CheckoutTransaction {
  constructor(private readonly prisma: Prisma.TransactionClient) {}

  async findOwnedAddress(
    customerId: string,
    addressId: string,
  ): Promise<CheckoutAddressRecord | null> {
    return this.prisma.customerAddress.findFirst({
      where: { id: addressId, customerId },
      select: { id: true, latitude: true, longitude: true },
    });
  }

  findShopSettings(shopId: string): Promise<ShopCheckoutSettingsRecord | null> {
    return this.prisma.shop.findUnique({
      where: { id: shopId },
      select: {
        id: true,
        ownerId: true,
        latitude: true,
        longitude: true,
        isOpen: true,
        isActive: true,
        minimumOrderAmount: true,
        deliveryFee: true,
        maximumDeliveryRadiusKm: true,
      },
    });
  }

  async reserveProduct(
    productId: string,
    quantity: number,
  ): Promise<ReservedProductRecord | null> {
    await this.prisma
      .$queryRaw`SELECT "id" FROM "products" WHERE "id" = ${productId}::uuid FOR UPDATE`;
    const product = await this.findProduct(productId);
    if (product && !quantityValid(quantity, product))
      throw new SellingSetupError(
        "Quantity does not meet the product minimum or increment.",
      );
    if (!STOCK_TRACKING_ENABLED) {
      // Stock tracking is off: sell any available product and keep its stock
      // level untouched. The row lock above still serialises concurrent orders.
      return product?.isAvailable &&
        product.category.status === CatalogStatus.ACTIVE
        ? product
        : null;
    }
    const updated = await this.prisma.product.updateMany({
      where: {
        id: productId,
        isAvailable: true,
        stockQuantity: { gte: quantity },
        category: { status: CatalogStatus.ACTIVE },
      },
      data: { stockQuantity: { decrement: quantity } },
    });
    if (updated.count !== 1) return null;

    return this.findProduct(productId);
  }

  findProduct(productId: string): Promise<ReservedProductRecord | null> {
    return this.prisma.product.findUnique({
      where: { id: productId },
      select: reservedProductSelect,
    });
  }

  findOrderByIdempotencyKey(
    customerId: string,
    idempotencyKey: string,
  ): Promise<OrderConfirmationRecord | null> {
    return findOrderByIdempotencyKey(this.prisma, customerId, idempotencyKey);
  }

  async createOrder(data: CheckoutOrderData): Promise<OrderConfirmationRecord> {
    const created = await this.prisma.order.create({
      data: {
        customerId: data.customerId,
        idempotencyKey: data.idempotencyKey ?? null,
        stockReserved: STOCK_TRACKING_ENABLED,
        shopId: data.shopId,
        deliveryAddressId: data.deliveryAddressId,
        subtotal: data.subtotal,
        deliveryFee: data.deliveryFee,
        total: data.total,
        estimatedSubtotal: data.subtotal,
        estimatedTotal: data.total,
        packingRequired: data.items.some((item) => item.sellingUnit === "KG"),
        customerNote: data.customerNote,
        items: { create: data.items },
      },
      select: { id: true },
    });

    // Read relations after the nested write has completed within this transaction.
    return this.prisma.order.findUniqueOrThrow({
      where: { id: created.id },
      select: orderConfirmationSelect,
    });
  }

  createNotifications(
    notifications: readonly NotificationCreateRecord[],
  ): Promise<void> {
    return createNotifications(this.prisma, notifications);
  }
}

export class PrismaCheckoutRepository implements CheckoutRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async transaction<T>(
    operation: (transaction: CheckoutTransaction) => Promise<T>,
  ): Promise<T> {
    return withSerializableRetry(() =>
      this.prisma.$transaction(
        (prismaTransaction) =>
          operation(new PrismaCheckoutTransaction(prismaTransaction)),
        {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
          maxWait: 10_000,
          timeout: 30_000,
        },
      ),
    );
  }

  findOrderForCustomer(
    customerId: string,
    orderId: string,
  ): Promise<OrderConfirmationRecord | null> {
    return this.prisma.order.findFirst({
      where: { id: orderId, customerId },
      select: orderConfirmationSelect,
    });
  }

  findOrderByIdempotencyKey(
    customerId: string,
    idempotencyKey: string,
  ): Promise<OrderConfirmationRecord | null> {
    return findOrderByIdempotencyKey(this.prisma, customerId, idempotencyKey);
  }
}

function findOrderByIdempotencyKey(
  prisma: Prisma.TransactionClient,
  customerId: string,
  idempotencyKey: string,
): Promise<OrderConfirmationRecord | null> {
  return prisma.order.findUnique({
    where: { customerId_idempotencyKey: { customerId, idempotencyKey } },
    select: orderConfirmationSelect,
  });
}
