"use client";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { useText } from "@/features/i18n/components/locale-provider";
import { Text } from "@/features/i18n/components/text";

import { useState } from "react";
import { toast } from "sonner";

import { useRouter } from "next/navigation";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export function CustomerOrderCancellation({ orderId }: { orderId: string }) {
  const t = useText();
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);

  async function cancelOrder() {
    setPending(true);
    try {
      const response = await fetch(`/api/account/orders/${orderId}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reason || undefined }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        toast.error(
          t(payload?.error?.message ?? "Unable to cancel this order."),
        );
        return false;
      }
      toast.success(t("Order cancelled"));
      router.refresh();
      return true;
    } catch {
      toast.error(t("Unable to cancel this order."));
      return false;
    } finally {
      setPending(false);
    }
  }

  return (
    <Card
      as="section"
      className="gap-0 mt-6 p-5"
      aria-label={t("Cancel order")}
    >
      <h2 className="section-title">
        <Text value={t("Cancel this order")} />
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        <Text
          value={
            "Cancellation is available only before the shop confirms the order. "
          }
        />
      </p>
      <Label className="mt-4 block text-sm font-medium">
        <Text value={"Cancellation reason (optional) "} />
        <Textarea
          value={reason}
          maxLength={500}
          onChange={(event) => setReason(event.target.value)}
          className="mt-2 min-h-24 w-full"
        />
      </Label>
      <ConfirmAction
        title={t("Cancel this order")}
        description={t("Cancel this order? This cannot be undone.")}
        confirmLabel={t("Cancel order")}
        onConfirm={cancelOrder}
      >
        <Button
          variant="outline"
          type="button"
          disabled={pending}
          className="mt-4 self-start text-destructive hover:bg-destructive/10 hover:text-destructive"
        >
          {pending ? t("Cancelling…") : t("Cancel order")}
        </Button>
      </ConfirmAction>
    </Card>
  );
}
