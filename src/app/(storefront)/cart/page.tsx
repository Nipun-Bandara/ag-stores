import { PageHeader } from "@/components/ui/page-header";
import { getServerText } from "@/lib/i18n/server";
import { Text } from "@/features/i18n/components/text";
import type { Metadata } from "next";

import { CartView } from "@/features/cart/components/cart-view";
import { getAuthenticatedUser } from "@/lib/auth/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getServerText();
  return { title: `${t("Cart")} | AG Stores` };
}

export default async function CartPage() {
  const user = await getAuthenticatedUser();
  return (
    <section className="min-w-0 w-full">
      <PageHeader
        title={<Text value="Your cart" />}
        description={
          <Text value="Review the items in your cart and continue to checkout." />
        }
      />
      <div className="mt-6">
        <CartView signedIn={user !== null} />
      </div>
    </section>
  );
}
