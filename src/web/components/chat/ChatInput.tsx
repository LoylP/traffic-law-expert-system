"use client";

import clsx from "clsx";
import { ArrowUp } from "lucide-react";
import { useEffect, type RefObject } from "react";

export const MAX_LENGTH = 2000; // ConsultRequest.message
const COUNTER_FROM = 400;

type ChatInputProps = {
  value: string;
  onChange: (value: string) => void;
  onSend: (text: string) => void;
  busy: boolean;
  placeholder: string;
  /** Taller box for the first question. */
  large?: boolean;
  inputRef: RefObject<HTMLTextAreaElement | null>;
};

export function ChatInput({
  value,
  onChange,
  onSend,
  busy,
  placeholder,
  large = false,
  inputRef,
}: ChatInputProps) {
  const canSend = value.trim().length > 0 && !busy;

  // Grow with the content up to the CSS max-height (6 lines).
  // A width change re-wraps the text (and the placeholder), so watch it too.
  useEffect(() => {
    const area = inputRef.current;
    if (!area) return;
    const fit = () => {
      area.style.height = "auto";
      area.style.height = `${area.scrollHeight}px`;
    };
    fit();
    let width = area.clientWidth;
    const observer = new ResizeObserver(() => {
      if (area.clientWidth === width) return;
      width = area.clientWidth;
      fit();
    });
    observer.observe(area);
    return () => observer.disconnect();
  }, [value, inputRef]);

  const submit = () => {
    if (canSend) onSend(value.trim());
  };

  return (
    <div className="space-y-2">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
        className="flex items-end gap-2 rounded-xl border border-line-strong bg-surface p-2 shadow-card focus-within:border-accent"
      >
        <textarea
          ref={inputRef}
          rows={1}
          value={value}
          maxLength={MAX_LENGTH}
          aria-label="Mô tả tình huống"
          placeholder={placeholder}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            // isComposing: Enter that only confirms a Vietnamese IME word.
            if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            submit();
          }}
          className={clsx(
            "max-h-[156px] flex-1 resize-none bg-transparent px-2 py-2 leading-6 outline-none placeholder:text-fg-subtle",
            large ? "min-h-22 text-base" : "min-h-10",
          )}
        />
        <button
          type="submit"
          disabled={!canSend}
          aria-label="Gửi"
          title="Gửi"
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-fg hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ArrowUp size={18} aria-hidden />
        </button>
      </form>
      {value.length > COUNTER_FROM && (
        <p aria-live="polite" className="text-right text-xs text-fg-subtle tabular-nums">
          {value.length}/{MAX_LENGTH} ký tự
        </p>
      )}
    </div>
  );
}
