import { X } from "lucide-react";

type DeleteButtonProps = { title: string; onDelete: () => void; disabled?: boolean };

/** The × of a session row: shown on hover or focus, always visible on touch screens. */
export function DeleteButton({ title, onDelete, disabled }: DeleteButtonProps) {
  return (
    <button
      type="button"
      aria-label={`Xoá phiên “${title}”`}
      title="Xoá phiên"
      disabled={disabled}
      onClick={(event) => {
        event.stopPropagation(); // deleting must never open the session
        onDelete();
      }}
      className="flex size-8 shrink-0 items-center justify-center rounded-lg text-fg-subtle group-hover:opacity-100 hover:bg-surface hover:text-danger-fg focus-visible:opacity-100 disabled:hidden [@media(hover:hover)]:opacity-0"
    >
      <X size={16} aria-hidden />
    </button>
  );
}
