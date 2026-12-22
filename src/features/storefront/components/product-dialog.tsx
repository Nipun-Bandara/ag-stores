"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/**
 * Shows a product over the list it was opened from. The URL is the product's
 * own, so closing goes Back: the list underneath never unmounted and keeps its
 * scroll position and loaded pages.
 */
export function ProductDialog({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const router = useRouter();
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) router.back();
      }}
    >
      <DialogContent
        data-testid="product-dialog"
        className="max-h-[calc(100dvh-2rem)] max-w-2xl overflow-y-auto p-5 sm:p-6"
      >
        <DialogHeader className="mb-4">
          <DialogTitle className="break-words text-xl leading-snug">
            {title}
          </DialogTitle>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}
