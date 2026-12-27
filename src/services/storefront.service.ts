import {
  productPageInfo,
  type ProductPageRequest,
} from "@/lib/product-pagination";
import { tierViews, type DiscountTier } from "@/lib/pricing";
import { firstOrderQuantity } from "@/lib/quantity";
import { getDb } from "@/db";
import {
  PrismaStorefrontRepository,
  type StorefrontCategoryRecord,
  type StorefrontProductFilters,
  type StorefrontProductRecord,
  type StorefrontRepository,
} from "@/repositories/storefront.repository";
import { stockCovers } from "@/lib/inventory";

export interface StorefrontCategoryView {
  id: string;
  shopId: string;
  shopName: string;
  nameEn: string;
  nameSi: string | null;
  productCount: number;
}

export interface StorefrontProductView {
  id: string;
  shopId: string;
  shopName: string;
  categoryId: string;
  categoryNameEn: string;
  categoryNameSi: string | null;
  nameEn: string;
  nameSi: string | null;
  descriptionEn: string | null;
  descriptionSi: string | null;
  price: string;
  discountTiers: DiscountTier[];
  sellingUnit: "UNIT" | "KG";
  minimumOrderQuantity: number;
  orderingIncrement: number;
  stockQuantity: number;
  imageUrl: string | null;
  isOutOfStock: boolean;
}

function getStorefrontRepository(): StorefrontRepository {
  return new PrismaStorefrontRepository(getDb());
}

function toCategoryView(
  category: StorefrontCategoryRecord,
): StorefrontCategoryView {
  return {
    id: category.id,
    shopId: category.shopId,
    shopName: category.shop.name,
    nameEn: category.nameEn,
    nameSi: category.nameSi,
    productCount: category._count.products,
  };
}

function toProductView(
  product: StorefrontProductRecord,
): StorefrontProductView {
  return {
    id: product.id,
    shopId: product.shopId,
    shopName: product.shop.name,
    categoryId: product.categoryId,
    categoryNameEn: product.category.nameEn,
    categoryNameSi: product.category.nameSi,
    nameEn: product.nameEn,
    nameSi: product.nameSi,
    descriptionEn: product.descriptionEn,
    descriptionSi: product.descriptionSi,
    price: product.price.toFixed(2),
    discountTiers: tierViews(product.discountTiers),
    sellingUnit: product.sellingUnit,
    minimumOrderQuantity: Number(product.minimumOrderQuantity),
    orderingIncrement: Number(product.orderingIncrement),
    stockQuantity: Number(product.stockQuantity),
    imageUrl: product.imageUrl,
    isOutOfStock: !stockCovers(
      Number(product.stockQuantity),
      firstOrderQuantity(product),
    ),
  };
}

export async function listStorefrontCategories(
  limit?: number,
  repository: StorefrontRepository = getStorefrontRepository(),
): Promise<StorefrontCategoryView[]> {
  return (await repository.findCategories(limit)).map(toCategoryView);
}

export async function getStorefrontCategory(
  categoryId: string,
  repository: StorefrontRepository = getStorefrontRepository(),
): Promise<StorefrontCategoryView | null> {
  const category = await repository.findCategoryById(categoryId);
  return category ? toCategoryView(category) : null;
}

export async function listStorefrontProducts(
  filters: StorefrontProductFilters = {},
  repository: StorefrontRepository = getStorefrontRepository(),
): Promise<StorefrontProductView[]> {
  return (await repository.findProducts(filters)).map(toProductView);
}

/** Up to `perCategory` products of each category, keyed by category id. */
export async function listTopProductsByCategory(
  categoryIds: string[],
  perCategory: number,
  repository: StorefrontRepository = getStorefrontRepository(),
): Promise<Map<string, StorefrontProductView[]>> {
  const rows = new Map<string, StorefrontProductView[]>();
  for (const record of await repository.findTopProductsByCategory(
    categoryIds,
    perCategory,
  )) {
    const product = toProductView(record);
    const row = rows.get(product.categoryId);
    if (row) row.push(product);
    else rows.set(product.categoryId, [product]);
  }
  return rows;
}

export async function getStorefrontProduct(
  productId: string,
  repository: StorefrontRepository = getStorefrontRepository(),
): Promise<StorefrontProductView | null> {
  const product = await repository.findProductById(productId);
  return product ? toProductView(product) : null;
}

export async function getStorefrontProductPage(
  filters: StorefrontProductFilters,
  request: ProductPageRequest,
  repository: StorefrontRepository = getStorefrontRepository(),
) {
  const pagination = productPageInfo(
    await repository.countProducts(filters),
    request,
  );
  const products = await repository.findProducts({
    ...filters,
    page: pagination.page,
    pageSize: pagination.pageSize,
    limit: pagination.pageSize,
  });
  return { products: products.map(toProductView), ...pagination };
}

/**
 * Products on pages 2..throughPage, in catalogue order, for restoring a phone
 * catalogue that had already loaded more pages by scrolling.
 */
export async function getStorefrontProductsThroughPage(
  filters: StorefrontProductFilters,
  pageSize: number,
  throughPage: number,
  repository: StorefrontRepository = getStorefrontRepository(),
): Promise<StorefrontProductView[]> {
  if (throughPage < 2) return [];
  const pages = await Promise.all(
    Array.from({ length: throughPage - 1 }, (_, index) =>
      repository.findProducts({
        ...filters,
        page: index + 2,
        pageSize,
        limit: pageSize,
      }),
    ),
  );
  return pages.flat().map(toProductView);
}
