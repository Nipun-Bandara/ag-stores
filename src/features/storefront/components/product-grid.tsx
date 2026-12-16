import { ProductCard } from "@/features/storefront/components/product-card";
import type { Locale } from "@/lib/i18n/config";
import type { StorefrontProductView } from "@/services/storefront.service";
import { Text } from "@/features/i18n/components/text";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";

export function ProductGrid({
  products,
  locale = "en",
  localizedRoute = false,
  emptyMessage = "No products match your selection.",
}: {
  products: StorefrontProductView[];
  locale?: Locale;
  localizedRoute?: boolean;
  emptyMessage?: string;
}) {
  if (products.length === 0) {
    return (
      <Empty role="status" className="mt-4 bg-card">
        <EmptyHeader>
          <EmptyTitle>{emptyMessage}</EmptyTitle>
          <EmptyDescription>
            <Text value="Try another category or search term." />
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <div className="@container/catalogue">
      <div className="grid gap-4 @min-[40rem]/catalogue:grid-cols-2 @min-[64rem]/catalogue:grid-cols-3">
        {products.map((product) => (
          <ProductCard
            key={product.id}
            product={product}
            locale={locale}
            localizedRoute={localizedRoute}
          />
        ))}
      </div>
    </div>
  );
}
