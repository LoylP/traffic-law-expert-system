"use client";

import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";

type ConfirmDialogProps = {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
};

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  return (
    <Sheet open={open} onClose={onClose} side="confirm" label={title}>
      <div className="space-y-3 p-5">
        <h2 className="text-base font-semibold">{title}</h2>
        <p className="text-sm text-fg-muted">{message}</p>
        <div className="flex justify-end gap-2 pt-1">
          <Button autoFocus onClick={onClose}>
            Huỷ
          </Button>
          <Button variant="primary" onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
