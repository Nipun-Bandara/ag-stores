import { getLocaleContext as getPriceLocaleContext } from "@/lib/i18n/server";
import { PriceSummary } from "@/features/pricing/price-display";
import { getServerText } from "@/lib/i18n/server";
import { Text } from "@/features/i18n/components/text";
import { BilingualText } from "@/features/i18n/components/bilingual-text";
import { OrderStatusBadge } from "@/features/orders/order-status-badge";
import type { Metadata } from "next";

import Link from "next/link";
import { notFound } from "next/navigation";

import { UserRole } from "@/generated/prisma/client";
import { requireRole } from "@/lib/auth/server";
import { CheckoutError, getCustomerOrder } from "@/services/checkout.service";
import { orderIdSchema } from "@/validations/checkout";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getServerText();
  return { title: `${t("Order confirmed")} | AG Stores` };
}

export default async function OrderConfirmationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const orderId = orderIdSchema.safeParse((await params).id);
  if (!orderId.success) notFound();
  const user = await requireRole(UserRole.CUSTOMER, `/orders/${orderId.data}`);
  const order = await getCustomerOrder(user, orderId.data).catch((error) => {
    if (error instanceof CheckoutError && error.code === "ORDER_NOT_FOUND") {
      notFound();
    }
    throw error;
  });

  const { locale: priceLocale } = await getPriceLocaleContext();
  return (
    <section className="min-w-0 w-full">
      <Card as="section" className="gap-0 p-4 sm:p-6">
        <div className="action-group">
          <span className="font-medium text-success">
            <Text value={"Order confirmed "} />
          </span>
          <OrderStatusBadge status={order.status} />
        </div>
        <h1 className="mt-5 page-title">
          <Text value={"Thank you for your order "} />
        </h1>
        <p className="mt-3 text-muted-foreground">
          <Text value={"Pay with cash when your delivery arrives. "} />
        </p>
        <dl className="mt-6 grid gap-4 border-y py-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">
              <Text value={"Order number"} />
            </dt>
            <dd className="mt-1 break-all font-medium text-foreground">
              {order.id}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">
              <Text value={"Shop"} />
            </dt>
            <dd className="mt-1 font-medium text-foreground">
              {order.shopName}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">
              <Text value={"Delivery address"} />
            </dt>
            <dd className="mt-1 font-medium text-foreground">
              {order.deliveryAddress.label} · {order.deliveryAddress.address}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">
              <Text value={"Payment"} />
            </dt>
            <dd className="mt-1 font-medium text-foreground">
              <Text value={"Cash on Delivery"} />
            </dd>
          </div>
        </dl>

        <section className="mt-8" aria-labelledby="confirmed-items-heading">
          <h2
            id="confirmed-items-heading"
            className="section-title text-foreground"
          >
            <Text value={"Products "} />
          </h2>
          <div className="mt-3 divide-y">
            {order.items.map((item) => (
              <div
                key={item.productId}
                className="flex flex-wrap justify-between gap-4 py-4 text-sm"
              >
                <div>
                  <span className="block font-medium text-foreground">
                    <BilingualText english={item.name} sinhala={item.nameSi} />
                  </span>
                  <span className="text-muted-foreground">
                    <Text
                      value={
                        item.sellingUnit === "KG"
                          ? "Requested weight"
                          : "Quantity"
                      }
                    />
                    : {item.quantity}{" "}
                    <Text
                      value={item.sellingUnit === "KG" ? "kg" : "units"}
                    />{" "}
                  </span>
                  {item.sellingUnit === "KG" ? (
                    <span className="block text-muted-foreground">
                      <Text value="Packed weight" />:{" "}
                      {item.packedQuantity === null ? (
                        <Text value="Not confirmed" />
                      ) : (
                        `${item.packedQuantity} kg`
                      )}
                    </span>
                  ) : null}
                  <PriceSummary
                    pricing={item}
                    sellingUnit={item.sellingUnit}
                    locale={priceLocale}
                  />
                </div>
                <span className="font-medium">LKR {item.lineTotal}</span>
              </div>
            ))}
          </div>
        </section>

        <dl className="mt-6 space-y-3 border-t pt-6 text-sm">
          {order.packingRequired ? (
            <>
              <div className="flex flex-wrap gap-2 justify-between">
                <dt>
                  <Text value="Estimated subtotal" />
                </dt>
                <dd>LKR {order.estimatedSubtotal ?? order.subtotal}</dd>
              </div>
              <div className="flex flex-wrap gap-2 justify-between">
                <dt>
                  <Text value="Estimated total" />
                </dt>
                <dd>LKR {order.estimatedTotal ?? order.total}</dd>
              </div>
              <p>
                <Text
                  value={
                    order.packingFinalizedAt
                      ? "Final amount to collect"
                      : "Amount is estimated until packing is finalized"
                  }
                />
              </p>
            </>
          ) : null}
          <div className="flex flex-wrap gap-2 justify-between">
            <dt>
              <Text value={"Subtotal"} />
            </dt>
            <dd>LKR {order.subtotal}</dd>
          </div>
          <div className="flex flex-wrap gap-2 justify-between">
            <dt>
              <Text value={"Delivery fee"} />
            </dt>
            <dd>LKR {order.deliveryFee}</dd>
          </div>
          <div className="flex flex-wrap gap-2 justify-between text-lg font-semibold text-foreground">
            <dt>
              <Text value={"Total"} />
            </dt>
            <dd data-testid="confirmed-total">LKR {order.total}</dd>
          </div>
        </dl>
        {order.deliveryInstructions ? (
          <div className="mt-6 border-t pt-4">
            <p className="font-medium text-foreground">
              <Text value={"Delivery instructions"} />
            </p>

            <p className="mt-1 text-muted-foreground">
              {order.deliveryInstructions}
            </p>
          </div>
        ) : null}
        <div className="action-group mt-6">
          <Link
            href={`/account/orders/${order.id}`}
            className={buttonVariants({
              variant: "default",
            })}
          >
            <Text value={"Track this order "} />
          </Link>
          <Link
            href="/products"
            className={buttonVariants({
              variant: "outline",
            })}
          >
            <Text value={"Continue shopping "} />
          </Link>
        </div>
      </Card>
    </section>
  );
}
