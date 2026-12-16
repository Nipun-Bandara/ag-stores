"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

import { Button, type ButtonProps } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export function IconActionButton({
  label,
  children,
  size = "icon",
  variant,
  className,
  ...props
}: Omit<ButtonProps, "children" | "aria-label"> & {
  label: string;
  children: ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            {...props}
            size={size}
            variant={variant}
            aria-label={label}
            className={cn(
              size === "icon-sm" && "max-md:size-control",
              variant === "destructive" &&
                "bg-destructive/10 text-destructive hover:bg-destructive/20",
              variant === "success" &&
                "bg-success/10 text-success hover:bg-success/20",
              className,
            )}
          >
            {children}
          </Button>
        }
      />
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
