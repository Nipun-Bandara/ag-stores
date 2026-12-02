import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { navigationLinkClassName } from "@/components/ui/back-link";
import { Card } from "@/components/ui/card";
import { ImageWithFallback } from "@/components/ui/image-with-fallback";
import { AddToCartButton } from "@/features/cart/components/add-to-cart-button";
import { CataloguePricing } from "@/features/pricing/catalogue-pricing";
import {
  getDictionary,
  localizeBilingual,
  routePath,
  type Locale,
} from "@/lib/i18n/config";
import { cn } from "@/lib/utils";
import type { StorefrontProductView } from "@/services/storefront.service";

/**
 * Everything a shopper needs about one product: image, stock, pricing,
 * description and add to cart. Shared by the product page (shared links,
 * refresh) and the product dialog opened from a list.
 */
export function ProductDetails({
  product,
  locale,
  localizedRoute,
  variant = "page",
}: {
  product: StorefrontProductView;
  locale: Locale;
  localizedRoute: boolean;
  /** The dialog uses a tighter layout and its own title element. */
  variant?: "page" | "dialog";
}) {
  const copy = getDictionary(locale).storefront;
  const name = localizeBilingual(product.nameEn, product.nameSi, locale);
  const description = localizeBilingual(
    product.descriptionEn ?? "",
    product.descriptionSi,
    locale,
  );
  const categoryName = localizeBilingual(
    product.categoryNameEn,
    product.categoryNameSi,
    locale,
  );
  const inDialog = variant === "dialog";

  return (
    <div
      className={cn(
        "grid min-w-0 items-start gap-5",
        inDialog
          ? "sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-6"
          : "mt-4 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-6 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-8",
      )}
    >
      <Card
        className={cn(
          "mx-auto gap-0 overflow-hidden rounded-xl border border-border py-0 shadow-none ring-0 sm:mx-0",
          inDialog ? "w-40" : "w-40 sm:w-48 lg:w-56",
        )}
      >
        <ImageWithFallback
          src={product.imageUrl}
          alt={name}
          fallback={copy.noImage}
          sizes={
            inDialog
              ? "160px"
              : "(min-width: 1024px) 224px, (min-width: 640px) 192px, 160px"
          }
          className="aspect-square w-full"
        />
      </Card>
      <section className="min-w-0">
        {inDialog ? null : (
          <h1 className="break-words text-2xl font-semibold leading-snug tracking-tight text-foreground sm:text-3xl">
            {name}
          </h1>
        )}
        {/* Stock on the left, category on the right; a long category name
            wraps in its own column instead of dropping to a new line. */}
        <div
          className={cn(
            "flex items-center justify-between gap-4",
            !inDialog && "mt-3",
          )}
        >
          <Badge
            variant={product.isOutOfStock ? "destructive" : "success"}
            className="shrink-0"
          >
            {product.isOutOfStock ? copy.outOfStock : copy.inStock}
          </Badge>
          <Link
            href={routePath(
              `/categories/${product.categoryId}`,
              locale,
              localizedRoute,
            )}
            className={navigationLinkClassName(
              "ml-auto justify-end break-words text-right",
            )}
          >
            {categoryName}
            <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
          </Link>
        </div>
        <div className="mt-5 border-y border-border py-4 [&_p]:leading-6 [&_ul]:mt-2 [&_li]:py-1">
          <CataloguePricing product={{ ...product, name }} locale={locale} />
        </div>
        {description ? (
          <p className="mt-5 whitespace-pre-line break-words text-sm leading-7 text-muted-foreground">
            {description}
          </p>
        ) : null}
        <div className="mt-6">
          <AddToCartButton
            locale={locale}
            localizedRoute={localizedRoute}
            product={{
              id: product.id,
              name,
              nameEn: product.nameEn,
              nameSi: product.nameSi,
              price: product.price,
              discountTiers: product.discountTiers,
              sellingUnit: product.sellingUnit,
              minimumOrderQuantity: product.minimumOrderQuantity,
              orderingIncrement: product.orderingIncrement,
              stockQuantity: product.stockQuantity,
              imageUrl: product.imageUrl,
            }}
            className="h-10 px-6"
          />
        </div>
      </section>
    </div>
  );
}
