import Link from "next/link";
import { AddToCartButton } from "@/features/cart/components/add-to-cart-button";
import { CompactProductPrice } from "./compact-product-price";
import {
  getDictionary,
  localizeBilingual,
  routePath,
  type Locale,
} from "@/lib/i18n/config";
import type { StorefrontProductView } from "@/services/storefront.service";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ImageWithFallback } from "@/components/ui/image-with-fallback";

export function ProductCard({
  product,
  locale = "en",
  localizedRoute = false,
}: {
  product: StorefrontProductView;
  locale?: Locale;
  localizedRoute?: boolean;
}) {
  const copy = getDictionary(locale).storefront;
  const name = localizeBilingual(product.nameEn, product.nameSi, locale);
  const href = routePath(`/products/${product.id}`, locale, localizedRoute);
  const cartProduct = { ...product, name };
  return (
    <Card
      as="article"
      className="h-full gap-4 p-4 transition-colors hover:ring-primary/40"
      data-testid="product-card"
    >
      <div className="flex items-start gap-4">
        <Link
          href={href}
          aria-label={`${copy.viewProduct}: ${name}`}
          className="shrink-0 rounded-lg"
        >
          <ImageWithFallback
            src={product.imageUrl}
            alt={name}
            fallback={copy.noImage}
            sizes="96px"
            className="size-20 rounded-lg sm:size-24"
          />
        </Link>
        <div className="min-w-0">
          <h3 className="text-base font-semibold leading-snug">
            <Link
              href={href}
              className="hover:text-primary"
              title={copy.viewProduct}
            >
              {name}
            </Link>
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            {localizeBilingual(
              product.categoryNameEn,
              product.categoryNameSi,
              locale,
            )}
          </p>
          <div className="mt-2">
            <CompactProductPrice product={cartProduct} locale={locale} />
          </div>
        </div>
      </div>
      <div className="action-group mt-auto justify-between border-t pt-3">
        <Badge variant={product.isOutOfStock ? "destructive" : "success"}>
          {product.isOutOfStock ? copy.outOfStock : copy.inStock}
        </Badge>
        <AddToCartButton
          compact
          locale={locale}
          localizedRoute={localizedRoute}
          product={cartProduct}
        />
      </div>
    </Card>
  );
}
