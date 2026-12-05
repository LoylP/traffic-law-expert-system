"use client";

import { stepSentence } from "@/lib/explain";
import { useLabels } from "@/lib/labels";
import type { TraceStep } from "@/types/chat";

const TYPES: Record<TraceStep["type"], string> = {
  derive: "Suy diễn",
  classify: "Phân loại",
  escalate: "Chuyển khung",
  exclude: "Loại trừ",
  ask: "Hỏi lại",
  temporal: "Thời gian",
  note: "Ghi chú",
  ground: "Ánh xạ ngữ nghĩa",
};

export function ReasoningTimeline({ steps }: { steps: TraceStep[] }) {
  const labels = useLabels();
  if (steps.length === 0) {
    return <p className="text-sm text-fg-muted">Không có luật nào được kích hoạt.</p>;
  }
  return (
    <ol className="ml-3">
      {steps.map((step, index) => (
        <li
          key={`${step.rule_id}-${index}`}
          className="relative border-l border-line-strong pb-5 pl-6 last:border-transparent last:pb-0"
        >
          <span
            aria-hidden
            className="absolute top-0 -left-3 flex size-6 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-fg"
          >
            {index + 1}
          </span>
          <p className="text-sm break-words">{stepSentence(step, labels)}</p>
          <p className="mt-0.5 text-[11px] break-all text-fg-subtle">
            {TYPES[step.type] ?? step.type} · {step.rule_id}
          </p>
        </li>
      ))}
    </ol>
  );
}
