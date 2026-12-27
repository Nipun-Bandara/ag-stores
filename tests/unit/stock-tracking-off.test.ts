import { describe, expect, it } from "vitest";

import { CatalogStatus, Prisma } from "@/generated/prisma/client";
import {
  cartReducer,
  emptyCartState,
  isValidCartItem,
  type CartProduct,
} from "@/features/cart/cart-state";
import {
  STOCK_TRACKING_ENABLED,
  UNTRACKED_LINE_LIMIT,
  stockCovers,
  stockLimit,
} from "@/lib/inventory";
import type {
  CartProductRecord,
  CartRepository,
} from "@/repositories/cart.repository";
import { validateCartForCheckout } from "@/services/cart.service";

const productId = "44f5bfe2-22ca-46a3-943b-3b01ed7cf1c2";

function record(overrides: Partial<CartProductRecord> = {}): CartProductRecord {
  return {
    id: productId,
    nameEn: "Red Rice",
    nameSi: null,
    discountTiers: [],
    price: new Prisma.Decimal("475.25"),
    stockQuantity: new Prisma.Decimal(0),
    sellingUnit: "UNIT",
    minimumOrderQuantity: new Prisma.Decimal(1),
    orderingIncrement: new Prisma.Decimal(1),
    isAvailable: true,
    category: { status: CatalogStatus.ACTIVE },
    shop: {
      id: "a4f5bfe2-22ca-46a3-943b-3b01ed7cf1c2",
      deliveryFee: new Prisma.Decimal("250.00"),
    },
    ...overrides,
  };
}

function repository(product: CartProductRecord): CartRepository {
  return {
    async findProductsByIds() {
      return [product];
    },
  };
}

describe("with stock tracking off", () => {
  it("is off", () => {
    expect(STOCK_TRACKING_ENABLED).toBe(false);
    expect(stockCovers(0, 50)).toBe(true);
    expect(stockLimit(3)).toBe(UNTRACKED_LINE_LIMIT);
    expect(stockCovers(0, UNTRACKED_LINE_LIMIT + 1)).toBe(false);
  });

  it("adds and keeps products in the cart whatever their stock", () => {
    const product: CartProduct = {
      id: productId,
      name: "Red Rice",
      price: "420.00",
      stockQuantity: 0,
      imageUrl: null,
    };
    const added = cartReducer(emptyCartState, { type: "add", product });
    const updated = cartReducer(added, {
      type: "update",
      productId,
      quantity: 12,
    });

    expect(updated.items).toEqual([{ ...product, quantity: 12 }]);
    expect(isValidCartItem(updated.items[0]!)).toBe(true);

    const tooMany = cartReducer(updated, {
      type: "update",
      productId,
      quantity: UNTRACKED_LINE_LIMIT + 1,
    });
    expect(tooMany).toBe(updated);
  });

  it("prices any quantity of an available product with no stock", async () => {
    const result = await validateCartForCheckout(
      { items: [{ productId, quantity: 20 }] },
      repository(record()),
    );
    expect(result.items[0]).toMatchObject({ quantity: 20, stockQuantity: 0 });
  });

  it("rejects more than the per-order limit of one product", async () => {
    await expect(
      validateCartForCheckout(
        { items: [{ productId, quantity: UNTRACKED_LINE_LIMIT + 1 }] },
        repository(record()),
      ),
    ).rejects.toMatchObject({ code: "INVALID_QUANTITY" });
  });

  it("still rejects products the owner made unavailable", async () => {
    await expect(
      validateCartForCheckout(
        { items: [{ productId, quantity: 1 }] },
        repository(record({ isAvailable: false })),
      ),
    ).rejects.toMatchObject({ code: "PRODUCT_UNAVAILABLE" });
  });
});
