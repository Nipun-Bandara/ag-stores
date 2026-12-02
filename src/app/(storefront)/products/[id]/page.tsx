import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BackLink } from "@/components/ui/back-link";
import { ProductDetails } from "@/features/storefront/components/product-details";
import { routePath } from "@/lib/i18n/config";
import { getLocaleContext, getServerText } from "@/lib/i18n/server";
import { translate } from "@/lib/i18n/text";
import { getStorefrontProduct } from "@/services/storefront.service";
import { productIdSchema } from "@/validations/product";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getServerText();
  return { title: `${t("Product")} | AG Stores` };
}

/**
 * Full product page for shared links and refreshes. Opening a product from a
 * list shows the same details in a dialog instead (see @modal).
 */
export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const productId = productIdSchema.safeParse((await params).id);
  if (!productId.success) notFound();
  const [{ locale, localizedRoute }, product] = await Promise.all([
    getLocaleContext(),
    getStorefrontProduct(productId.data),
  ]);
  if (!product) notFound();

  return (
    <section className="min-w-0 w-full max-w-5xl">
      <BackLink href={routePath("/products", locale, localizedRoute)}>
        {translate(locale, "Back to products")}
      </BackLink>
      <ProductDetails
        product={product}
        locale={locale}
        localizedRoute={localizedRoute}
      />
    </section>
  );
}
