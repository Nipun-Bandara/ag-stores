import {
  orderPricingSnapshot,
  calculatePricing,
  tierViews,
} from "@/lib/pricing";
import { quantityValid } from "@/lib/quantity";
import { getDb } from "@/db";
import { CatalogStatus, NotificationType } from "@/generated/prisma/client";
import {
  addMinorUnits,
  minorUnitsToMoney,
  moneyToMinorUnits,
} from "@/lib/money";
import {
  PrismaCheckoutRepository,
  type CheckoutRepository,
  type OrderConfirmationRecord,
  type ReservedProductRecord,
} from "@/repositories/checkout.repository";
import { isUniqueConstraintError } from "@/repositories/auth.repository";
import { calculateDistance } from "@/services/geographic-distance.service";
import { buildOrderNotifications } from "@/services/order-notification.service";
import type { AuthenticatedUser } from "@/types/auth";
import type { CheckoutInput } from "@/validations/checkout";
import { STOCK_TRACKING_ENABLED, UNTRACKED_LINE_LIMIT } from "@/lib/inventory";

type CheckoutErrorCode =
  | "CUSTOMER_ONLY"
  | "INVALID_QUANTITY"
  | "EMPTY_CART"
  | "ADDRESS_NOT_FOUND"
  | "PRODUCT_UNAVAILABLE"
  | "INSUFFICIENT_STOCK"
  | "MULTIPLE_SHOPS"
  | "SHOP_INACTIVE"
  | "SHOP_CLOSED"
  | "MINIMUM_ORDER_NOT_MET"
  | "OUTSIDE_DELIVERY_RADIUS"
  | "ORDER_NOT_FOUND";

export class CheckoutError extends Error {
  constructor(
    readonly code: CheckoutErrorCode,
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "CheckoutError";
  }
}

function getCheckoutRepository(): CheckoutRepository {
  return new PrismaCheckoutRepository(getDb());
}

function assertCustomer(user: AuthenticatedUser): void {
  if (user.role !== "CUSTOMER") {
    throw new CheckoutError(
      "CUSTOMER_ONLY",
      "Customer access is required.",
      403,
    );
  }
}

function toOrderView(order: OrderConfirmationRecord) {
  return {
    id: order.id,
    status: order.status,
    paymentMethod: order.paymentMethod,
    shopName: order.shop.name,
    deliveryAddress: order.deliveryAddress,
    subtotal: order.subtotal.toFixed(2),
    deliveryFee: order.deliveryFee.toFixed(2),
    total: order.total.toFixed(2),
    estimatedSubtotal: order.estimatedSubtotal?.toFixed(2) ?? null,
    estimatedTotal: order.estimatedTotal?.toFixed(2) ?? null,
    packingRequired: order.packingRequired,
    packingFinalizedAt: order.packingFinalizedAt?.toISOString() ?? null,
    deliveryInstructions: order.customerNote,
    createdAt: order.createdAt.toISOString(),
    items: order.items.map((item) => ({
      productId: item.productId,
      name: item.product.nameEn,
      nameSi: item.product.nameSi,
      quantity: Number(item.quantity),
      sellingUnit: item.sellingUnit,
      ...orderPricingSnapshot(item),
    })),
  };
}

export type OrderConfirmationView = ReturnType<typeof toOrderView>;

export interface CheckoutOptions {
  /** Retries with the same key return the order the first request created. */
  idempotencyKey?: string | null;
}

export interface CheckoutResult {
  order: OrderConfirmationView;
  /** True when an earlier request with the same idempotency key created it. */
  replayed: boolean;
}

export async function checkout(
  user: AuthenticatedUser,
  input: CheckoutInput,
  repository: CheckoutRepository = getCheckoutRepository(),
): Promise<OrderConfirmationView> {
  return (await checkoutIdempotent(user, input, {}, repository)).order;
}

export async function checkoutIdempotent(
  user: AuthenticatedUser,
  input: CheckoutInput,
  { idempotencyKey = null }: CheckoutOptions,
  repository: CheckoutRepository = getCheckoutRepository(),
): Promise<CheckoutResult> {
  assertCustomer(user);
  if (input.items.length === 0) {
    throw new CheckoutError("EMPTY_CART", "Your cart is empty.", 400);
  }

  try {
    return await placeOrder(user, input, repository, idempotencyKey);
  } catch (error) {
    // A concurrent request with the same key committed first.
    if (idempotencyKey && isUniqueConstraintError(error)) {
      const existing = await repository.findOrderByIdempotencyKey(
        user.id,
        idempotencyKey,
      );
      if (existing) return { order: toOrderView(existing), replayed: true };
    }
    throw error;
  }
}

function placeOrder(
  user: AuthenticatedUser,
  input: CheckoutInput,
  repository: CheckoutRepository,
  idempotencyKey: string | null,
): Promise<CheckoutResult> {
  return repository.transaction(async (transaction) => {
    if (idempotencyKey) {
      const existing = await transaction.findOrderByIdempotencyKey(
        user.id,
        idempotencyKey,
      );
      if (existing) return { order: toOrderView(existing), replayed: true };
    }

    const deliveryAddress = await transaction.findOwnedAddress(
      user.id,
      input.deliveryAddressId,
    );
    if (!deliveryAddress) {
      throw new CheckoutError(
        "ADDRESS_NOT_FOUND",
        "Select one of your saved delivery addresses.",
        404,
      );
    }

    const reservedProducts: Array<{
      product: ReservedProductRecord;
      quantity: number;
    }> = [];
    const sortedItems = [...input.items].sort((left, right) =>
      left.productId.localeCompare(right.productId),
    );
    for (const item of sortedItems) {
      // With tracking on, reserving checks quantity against stock instead.
      if (!STOCK_TRACKING_ENABLED && item.quantity > UNTRACKED_LINE_LIMIT) {
        throw new CheckoutError(
          "INVALID_QUANTITY",
          `You can order at most ${UNTRACKED_LINE_LIMIT} of one product at a time.`,
          409,
        );
      }
      const product = await transaction.reserveProduct(
        item.productId,
        item.quantity,
      );
      if (!product) {
        const current = await transaction.findProduct(item.productId);
        if (
          !current ||
          !current.isAvailable ||
          (STOCK_TRACKING_ENABLED && Number(current.stockQuantity) === 0) ||
          !current.shop.isActive ||
          current.category.status !== CatalogStatus.ACTIVE
        ) {
          throw new CheckoutError(
            "PRODUCT_UNAVAILABLE",
            "A product in your cart is no longer available.",
            409,
          );
        }
        throw new CheckoutError(
          "INSUFFICIENT_STOCK",
          `${current.nameEn} only has ${current.stockQuantity} available.`,
          409,
        );
      }
      if (
        !quantityValid(item.quantity, product) ||
        (item.sellingUnit ?? "UNIT") !== product.sellingUnit
      ) {
        throw new CheckoutError(
          "INVALID_QUANTITY",
          "Product selling setup changed. Review your cart quantity and unit.",
          409,
        );
      }
      reservedProducts.push({ product, quantity: item.quantity });
    }

    const shopIds = new Set(
      reservedProducts.map(({ product }) => product.shopId),
    );
    if (shopIds.size !== 1) {
      throw new CheckoutError(
        "MULTIPLE_SHOPS",
        "Items from different shops must be checked out separately.",
        409,
      );
    }

    let subtotalMinor = "0";
    const orderItems = reservedProducts.map(({ product, quantity }) => {
      const pricing = calculatePricing(
        product.price.toFixed(2),
        quantity,
        tierViews(product.discountTiers),
      );
      subtotalMinor = addMinorUnits(
        subtotalMinor,
        moneyToMinorUnits(pricing.lineTotal),
      );
      return {
        productId: product.id,
        quantity,
        unitPrice: pricing.unitPrice,
        regularPrice: pricing.regularPrice,
        appliedDiscount: pricing.appliedDiscount,
        sellingUnit: product.sellingUnit,
      };
    });
    const subtotal = minorUnitsToMoney(subtotalMinor);
    const shopId = reservedProducts[0]?.product.shopId ?? "";
    const shop = await transaction.findShopSettings(shopId);
    if (!shop || !shop.isActive) {
      throw new CheckoutError(
        "SHOP_INACTIVE",
        "This shop is not currently available.",
        409,
      );
    }
    if (!shop.isOpen) {
      throw new CheckoutError(
        "SHOP_CLOSED",
        "This shop is currently closed and cannot accept orders.",
        409,
      );
    }
    if (
      BigInt(subtotalMinor) <
      BigInt(moneyToMinorUnits(shop.minimumOrderAmount.toFixed(2)))
    ) {
      throw new CheckoutError(
        "MINIMUM_ORDER_NOT_MET",
        `The minimum order amount is LKR ${shop.minimumOrderAmount.toFixed(2)}.`,
        409,
      );
    }
    const distanceKm = calculateDistance(
      shop.latitude.toNumber(),
      shop.longitude.toNumber(),
      deliveryAddress.latitude.toNumber(),
      deliveryAddress.longitude.toNumber(),
    );
    if (distanceKm > shop.maximumDeliveryRadiusKm.toNumber()) {
      throw new CheckoutError(
        "OUTSIDE_DELIVERY_RADIUS",
        `The selected address is outside this shop's ${shop.maximumDeliveryRadiusKm.toFixed(2)} km delivery radius.`,
        409,
      );
    }
    const deliveryFee = shop.deliveryFee.toFixed(2);
    const total = minorUnitsToMoney(
      addMinorUnits(subtotalMinor, moneyToMinorUnits(deliveryFee)),
    );
    const order = await transaction.createOrder({
      customerId: user.id,
      idempotencyKey,
      shopId,
      deliveryAddressId: input.deliveryAddressId,
      subtotal,
      deliveryFee,
      total,
      customerNote: input.deliveryInstructions || null,
      items: orderItems,
    });
    await transaction.createNotifications(
      buildOrderNotifications(NotificationType.ORDER_PLACED, {
        orderId: order.id,
        customerId: user.id,
        shopOwnerId: shop.ownerId,
      }),
    );
    return { order: toOrderView(order), replayed: false };
  });
}

export async function getCustomerOrder(
  user: AuthenticatedUser,
  orderId: string,
  repository: CheckoutRepository = getCheckoutRepository(),
): Promise<OrderConfirmationView> {
  assertCustomer(user);
  const order = await repository.findOrderForCustomer(user.id, orderId);
  if (!order) {
    throw new CheckoutError("ORDER_NOT_FOUND", "Order not found.", 404);
  }
  return toOrderView(order);
}
