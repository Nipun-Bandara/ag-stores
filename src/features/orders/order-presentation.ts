import type { OrderStatus } from "@/generated/prisma/client";
import type { Locale } from "@/lib/i18n/config";
import { formatLocaleDate } from "@/lib/i18n/text";

export const orderStatusLabels: Record<OrderStatus, string> = {
  PLACED: "Placed",
  CONFIRMED: "Confirmed",
  PREPARING: "Preparing",
  READY_FOR_DELIVERY: "Ready for delivery",
  ASSIGNED: "Assigned",
  OUT_FOR_DELIVERY: "Out for delivery",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
  REJECTED: "Rejected",
  FAILED_DELIVERY: "Failed delivery",
};

export function formatOrderDate(value: string, locale: Locale = "en"): string {
  return formatLocaleDate(locale, value);
}

export const orderStatusVariants = {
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
} as const satisfies Record<
  OrderStatus,
  "info" | "success" | "muted" | "destructive"
>;

const indicatorColors = {
  success: "bg-success text-success-foreground",
  destructive: "bg-destructive/10 text-destructive",
  muted: "bg-muted text-muted-foreground",
  info: "bg-info/10 text-info",
};

export function orderIndicatorColor(status: OrderStatus) {
  return indicatorColors[orderStatusVariants[status]];
}
