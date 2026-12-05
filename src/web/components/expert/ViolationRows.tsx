"use client";

import { violationName } from "@/lib/explain";
import { citationChip, citationFull, formatMoney } from "@/lib/format";
import { useLabels } from "@/lib/labels";
import type { ConsultViolation, TraceStep } from "@/types/chat";

type ViolationRowsProps = { violations: ConsultViolation[]; chain?: TraceStep[] };

export function ViolationRows({ violations, chain = [] }: ViolationRowsProps) {
  const labels = useLabels();
  return (
    <ul className="divide-y divide-line">
      {violations.map((violation) => {
        const name = violationName(violation, chain, labels);
        return (
          <li key={violation.citation_id} className="flex items-start gap-3 py-3">
            <div className="min-w-0 flex-1 space-y-1">
              <p className="line-clamp-2 font-medium break-words" title={violation.description}>
                {name}
              </p>
              <span
                title={citationFull(violation.citation_id)}
                className="inline-block rounded-md border border-accent-line bg-accent-soft px-2 text-xs font-semibold text-accent"
              >
                {citationChip(violation.citation_id)}
              </span>
            </div>
            <p className="shrink-0 text-lg font-bold text-highlight tabular-nums">
              {formatMoney(violation.recommended_fine)}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
