import { notFound } from "next/navigation";

import { ProductDetails } from "@/features/storefront/components/product-details";
import { ProductDialog } from "@/features/storefront/components/product-dialog";
import { localizeBilingual } from "@/lib/i18n/config";
import { getLocaleContext } from "@/lib/i18n/server";
import { getStorefrontProduct } from "@/services/storefront.service";
import { productIdSchema } from "@/validations/product";

/**
 * Opening a product from Home, a category or the product list shows it in a
 * dialog over that page. A shared link or refresh renders products/[id].
 */
export default async function ProductDialogPage({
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
    <ProductDialog
      title={localizeBilingual(product.nameEn, product.nameSi, locale)}
    >
      <ProductDetails
        product={product}
        locale={locale}
        localizedRoute={localizedRoute}
        variant="dialog"
      />
    </ProductDialog>
  );
}
