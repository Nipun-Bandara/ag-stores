import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { LocaleProvider } from "@/features/i18n/components/locale-provider";
import { OrderStatusBadge } from "@/features/orders/order-status-badge";
import { orderStatusLabels } from "@/features/orders/order-presentation";
import type { OrderStatus } from "@/generated/prisma/client";
import { translate } from "@/lib/i18n/text";

afterEach(cleanup);

const variants = {
  PLACED: "info",
  CONFIRMED: "info",
  PREPARING: "info",
  READY_FOR_DELIVERY: "info",
  ASSIGNED: "info",
  OUT_FOR_DELIVERY: "info",
  DELIVERED: "success",
  CANCELLED: "muted",
  REJECTED: "destructive",
  FAILED_DELIVERY: "destructive",
} satisfies Record<OrderStatus, string>;

it.each(Object.keys(variants) as OrderStatus[])(
  "renders the semantic colour and translated label for %s",
  (status) => {
    const variant = variants[status];
    const label = orderStatusLabels[status];
    const view = render(<OrderStatusBadge status={status} />);
    const badge = view.getByText(label);
    expect(badge).toHaveClass(
      variant === "muted" ? "text-muted-foreground" : "text-" + variant,
      variant === "muted" ? "bg-muted" : "bg-" + variant + "/10",
    );
    view.rerender(
      <LocaleProvider locale="si">
        <OrderStatusBadge status={status} />
      </LocaleProvider>,
    );
    const translated = translate("si", label);
    expect(translated).not.toBe(label);
    expect(view.getByText(translated)).toHaveAttribute("data-variant", variant);
  },
);
