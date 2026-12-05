import clsx from "clsx";

import { formatMoney } from "@/lib/format";

type FineRangeBarProps = {
  range: [number, number];
  recommended: number;
  allowed: [number, number] | null;
};

/** Min, midpoint and max of the frame, with the position of the recommended fine. */
export function FineRangeBar({ range: [min, max], recommended, allowed }: FineRangeBarProps) {
  const middle = (min + max) / 2;
  const position = (value: number) =>
    max === min ? 50 : Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100));
  const direction = recommended > middle ? "up" : recommended < middle ? "down" : "mid";
  const note = {
    up: "Cao hơn mức trung bình do tình tiết tăng nặng",
    down: "Thấp hơn mức trung bình do tình tiết giảm nhẹ",
    mid: "Áp dụng mức trung bình của khung",
  }[direction];
  const shaded = allowed && allowed[1] > allowed[0] ? allowed : null;

  return (
    <figure
      aria-label={`Khung phạt từ ${formatMoney(min)} đến ${formatMoney(max)}, mức trung bình ${formatMoney(middle)}, mức đề xuất ${formatMoney(recommended)}. ${note}.`}
      className="space-y-1 tabular-nums"
    >
      <p className="text-[13px] text-fg-muted">
        Đề xuất{" "}
        <strong className="text-xl font-bold text-highlight">{formatMoney(recommended)}</strong>
      </p>
      <div aria-hidden className="relative mx-2 h-6">
        <div className="absolute inset-x-0 top-2 h-2 rounded-full bg-surface-2 ring-1 ring-line ring-inset" />
        {shaded && (
          <div
            className={clsx(
              "absolute top-2 h-2 rounded-full",
              direction === "down" ? "bg-good-line" : "bg-bad-line",
            )}
            style={{
              left: `${position(shaded[0])}%`,
              width: `${position(shaded[1]) - position(shaded[0])}%`,
            }}
          />
        )}
        <div className="absolute top-0.5 left-1/2 h-5 w-0.5 -translate-x-1/2 bg-fg-subtle" />
        <div
          className="absolute top-1 size-4 -translate-x-1/2 rounded-full border-[3px] border-surface bg-highlight shadow ring-1 ring-highlight"
          style={{ left: `${position(recommended)}%` }}
        />
      </div>
      <div aria-hidden className="grid grid-cols-3 text-xs text-fg-subtle">
        <span>
          Thấp nhất
          <span className="block text-fg-muted">{formatMoney(min)}</span>
        </span>
        <span className="text-center">
          Trung bình
          <span className="block text-fg-muted">{formatMoney(middle)}</span>
        </span>
        <span className="text-right">
          Cao nhất
          <span className="block text-fg-muted">{formatMoney(max)}</span>
        </span>
      </div>
      <figcaption
        className={clsx(
          "text-xs text-fg-muted",
          direction === "up" && "text-bad-fg",
          direction === "down" && "text-good-fg",
        )}
      >
        {note}.
      </figcaption>
    </figure>
  );
}
