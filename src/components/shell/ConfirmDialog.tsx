"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useMediaQuery } from "@/hooks/useMediaQuery";

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel = "Cancel",
  onConfirm,
  destructive = false,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
  destructive?: boolean;
  children?: ReactNode;
}) {
  const isTabletUp = useMediaQuery("(min-width: 744px)");

  const actions: ReactNode = (
    <>
      <Button
        variant="outline"
        className="h-11 rounded-full max-[743px]:h-[50px] max-[743px]:w-full"
        onClick={() => onOpenChange(false)}
      >
        {cancelLabel}
      </Button>
      <Button
        variant={destructive ? "destructive" : "default"}
        className="h-11 rounded-full max-[743px]:h-[50px] max-[743px]:w-full"
        onClick={onConfirm}
      >
        {confirmLabel}
      </Button>
    </>
  );

  if (isTabletUp) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          showCloseButton={false}
          className="max-w-[460px] rounded-[28px] p-6 sm:max-w-[460px]"
        >
          <DialogHeader>
            <DialogTitle className="text-xl font-semibold tracking-[-0.02em]">
              {title}
            </DialogTitle>
            {description ? (
              <DialogDescription>{description}</DialogDescription>
            ) : null}
          </DialogHeader>
          {children}
          <DialogFooter className="mx-0 mb-0 rounded-none border-0 bg-transparent p-0">
            {actions}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        showCloseButton={false}
        className="rounded-t-3xl px-4 pt-5 pb-[calc(16px+env(safe-area-inset-bottom))]"
      >
        <SheetHeader className="p-0">
          <SheetTitle className="text-xl font-semibold tracking-[-0.02em]">
            {title}
          </SheetTitle>
          {description ? (
            <SheetDescription>{description}</SheetDescription>
          ) : null}
        </SheetHeader>
        {children}
        <SheetFooter className="flex-col-reverse gap-2 p-0">{actions}</SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
