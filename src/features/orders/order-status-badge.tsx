import type { OrderStatus } from "@/generated/prisma/client";
import { Badge } from "@/components/ui/badge";
import { Text } from "@/features/i18n/components/text";
import { orderStatusLabels, orderStatusVariants } from "./order-presentation";

export function OrderStatusBadge({
  status,
  ...props
}: {
  status: OrderStatus;
  "data-testid"?: string;
}) {
  return (
    <Badge
      {...props}
      data-order-status={status}
      variant={orderStatusVariants[status]}
    >
      <Text value={orderStatusLabels[status]} />
    </Badge>
  );
}
