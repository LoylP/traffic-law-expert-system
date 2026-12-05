"use client";

import { useDeletion } from "@/lib/deletion";

export function Toaster() {
  const { toasts } = useDeletion();
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex flex-col items-center gap-2 px-4"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="animate-enter pointer-events-auto flex items-center gap-4 rounded-xl bg-fg py-2 pr-2 pl-4 text-sm font-medium text-bg shadow-lg"
        >
          <span className="py-1">{toast.message}</span>
          {toast.undo && (
            <button
              type="button"
              onClick={toast.undo}
              className="rounded-lg px-3 py-1 font-semibold underline underline-offset-4"
            >
              Hoàn tác
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
