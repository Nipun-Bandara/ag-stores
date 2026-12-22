"use client";
import { useCartQuote } from "@/features/cart/use-cart-quote";
import { PriceSummary } from "@/features/pricing/price-display";
import { useLocale, useText } from "@/features/i18n/components/locale-provider";
import { Text } from "@/features/i18n/components/text";
import { BilingualText } from "@/features/i18n/components/bilingual-text";

import { useRef, useState, type FormEvent } from "react";

import Link from "next/link";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useRouter } from "next/navigation";

import { useCart } from "@/features/cart/cart-store";
import {
  addMinorUnits,
  minorUnitsToMoney,
  moneyToMinorUnits,
} from "@/lib/money";
import type { CustomerAddressView } from "@/services/customer-address.service";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { CheckoutProductsSkeleton } from "./checkout-skeleton";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";

interface CheckoutPayload {
  data?: { id?: string };
  error?: { message?: string };
}

export function CheckoutView({
  addresses,
}: {
  addresses: CustomerAddressView[];
}) {
  const t = useText();
  const router = useRouter();
  const locale = useLocale();
  const { items, clear } = useCart();
  const { quote, quoteError, quotePending } = useCartQuote(items);
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  // One key per order attempt: a retry after a lost response returns the same
  // order instead of placing a duplicate. Rotated once the server has answered.
  const idempotencyKey = useRef<string | null>(null);
  const deliveryFee = quote?.deliveryFee;
  const total =
    quote && deliveryFee !== null && deliveryFee !== undefined
      ? minorUnitsToMoney(
          addMinorUnits(
            moneyToMinorUnits(quote.subtotal),
            moneyToMinorUnits(deliveryFee),
          ),
        )
      : null;
  const defaultAddress = addresses.find((address) => address.isDefault);

  async function submitOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!quote || quoteError || quotePending || pending) return;
    idempotencyKey.current ??= crypto.randomUUID();
    setError(undefined);
    setPending(true);
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/checkout", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKey.current,
      },
      body: JSON.stringify({
        deliveryAddressId: form.get("deliveryAddressId"),
        deliveryInstructions: form.get("deliveryInstructions"),
        items: items.map((item) => ({
          productId: item.id,
          quantity: item.quantity,
          sellingUnit: item.sellingUnit ?? "UNIT",
        })),
      }),
    }).catch(() => null);
    const payload = response
      ? ((await response.json().catch(() => ({}))) as CheckoutPayload)
      : {};

    // Keep the key only when the outcome is unknown (network error or 5xx).
    if (response && response.status < 500) idempotencyKey.current = null;

    if (!response?.ok || !payload.data?.id) {
      setError(t(payload.error?.message ?? "Unable to place your order."));
      setPending(false);
      return;
    }

    clear();
    router.push(`/orders/${payload.data.id}`);
  }

  if (items.length === 0) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>
            <Text value={"Your cart is empty "} />
          </EmptyTitle>
          <EmptyDescription>
            <Text
              value={"Add at least one available product before checkout. "}
            />
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Link href="/products" className={buttonVariants()}>
            <Text value={"Browse products "} />
          </Link>
        </EmptyContent>
      </Empty>
    );
  }

  if (addresses.length === 0) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>
            <Text value={"Add a delivery address first "} />
          </EmptyTitle>
          <EmptyDescription>
            <Text value={"Checkout needs one of your saved addresses. "} />
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Link href="/account/addresses" className={buttonVariants()}>
            <Text value={"Manage addresses "} />
          </Link>
        </EmptyContent>
      </Empty>
    );
  }

  return (
    <form
      onSubmit={submitOrder}
      className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]"
    >
      <div className="space-y-6">
        <Card as="section" className="gap-0 p-4 sm:p-6">
          <h2 className="section-title text-foreground">
            <Text value={"Delivery address "} />
          </h2>
          <RadioGroup
            className="mt-4"
            name="deliveryAddressId"
            defaultValue={defaultAddress?.id ?? addresses[0]?.id}
            required
          >
            {addresses.map((address) => (
              <Label
                key={address.id}
                className="flex cursor-pointer gap-3 rounded-xl border p-4 has-data-checked:border-primary has-data-checked:bg-primary/5"
              >
                <RadioGroupItem value={address.id} />
                <span className="min-w-0 break-words">
                  <span className="block font-semibold text-foreground">
                    {address.label}
                  </span>
                  <span className="mt-1 block text-sm text-muted-foreground">
                    {address.address}
                  </span>
                </span>
              </Label>
            ))}
          </RadioGroup>
        </Card>

        <Card as="section" className="gap-0 p-4 sm:p-6">
          <h2 className="section-title text-foreground">
            <Text value={"Review products "} />
          </h2>
          <div className="mt-4 divide-y" aria-busy={quotePending}>
            {quotePending ? (
              <CheckoutProductsSkeleton count={items.length} />
            ) : !quote ? (
              <p role="status">
                {t("Prices unavailable. Review the cart before checkout.")}
              </p>
            ) : null}
            {quote?.items.map((item) => (
              <div
                key={item.productId}
                data-testid="checkout-item"
                className="flex flex-wrap justify-between gap-4 py-4"
              >
                <div className="min-w-0">
                  <p className="break-words font-semibold text-foreground">
                    <BilingualText
                      english={item.name}
                      sinhala={item.nameSi ?? null}
                    />
                  </p>
                  <p className="text-sm text-muted-foreground">
                    <Text value={"Quantity "} />
                    {item.quantity}
                    {item.sellingUnit === "KG" ? " kg" : ""}
                  </p>
                </div>
                <PriceSummary
                  pricing={item}
                  sellingUnit={item.sellingUnit}
                  locale={locale}
                />
              </div>
            ))}
          </div>
        </Card>

        <Card as="section" className="gap-0 p-4 sm:p-6">
          <Label
            htmlFor="deliveryInstructions"
            className="text-base font-semibold text-foreground"
          >
            <Text value={t("Delivery instructions")} />{" "}
            <span className="font-normal">
              <Text value={t("(optional)")} />
            </span>
          </Label>
          <Textarea
            id="deliveryInstructions"
            name="deliveryInstructions"
            maxLength={1000}
            rows={4}
            placeholder={t("Gate code, landmark, or delivery note")}
            className="mt-3 w-full p-3"
          />
        </Card>
      </div>

      <Card as="aside" className="h-fit gap-0 p-4 sm:p-6 lg:sticky lg:top-4">
        <h2 className="section-title text-foreground">
          <Text value={t("Order summary")} />
        </h2>
        <dl
          className="mt-4 space-y-4 text-sm tabular-nums"
          aria-busy={quotePending}
        >
          <div className="flex flex-wrap gap-2 justify-between">
            <dt>
              <Text value={t("Subtotal")} />
            </dt>
            <dd data-testid="checkout-subtotal">
              {quotePending ? (
                <Skeleton aria-hidden="true" className="h-5 w-24" />
              ) : quote ? (
                `LKR ${quote.subtotal}`
              ) : (
                "—"
              )}
            </dd>
          </div>
          <div className="flex flex-wrap gap-2 justify-between">
            <dt>
              <Text value={t("Delivery fee")} />
            </dt>
            <dd data-testid="checkout-delivery-fee">
              {quotePending ? (
                <Skeleton aria-hidden="true" className="h-5 w-24" />
              ) : deliveryFee ? (
                `LKR ${deliveryFee}`
              ) : (
                t("Calculated at confirmation")
              )}
            </dd>
          </div>
          <div className="flex flex-wrap gap-2 justify-between border-t pt-4 text-base font-semibold text-foreground">
            <dt>
              <Text value={t("Total")} />
            </dt>
            <dd aria-live="polite" data-testid="checkout-total">
              {quotePending ? (
                <Skeleton aria-hidden="true" className="h-6 w-24" />
              ) : total ? (
                `LKR ${total}`
              ) : (
                t("Calculated at confirmation")
              )}
            </dd>
          </div>
        </dl>
        <div className="mt-4 border-t pt-4">
          <span className="block font-semibold">
            <Text value={t("Payment method")} />
          </span>
          <span className="mt-1 block text-muted-foreground">
            <Text value={"Cash on Delivery "} />
          </span>
        </div>
        <p className="mt-4 text-xs leading-5 text-muted-foreground">
          <Text
            value={
              "Prices, availability, stock, delivery fee, and total are recalculated by the server when you confirm. "
            }
          />
        </p>
        {error || quoteError ? (
          <Alert variant="destructive" className="mt-4" role="alert">
            {t(error ?? quoteError ?? "Unable to validate the cart.")}
          </Alert>
        ) : null}
        <Button
          variant="default"
          type="submit"
          disabled={pending || !quote || !!quoteError || quotePending}
          className="mt-4 min-h-11 w-full"
        >
          {pending ? t("Placing order…") : t("Confirm Cash on Delivery order")}
        </Button>
      </Card>
    </form>
  );
}
