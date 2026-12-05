"use client";

import clsx from "clsx";

import { factGroup } from "@/components/expert/EvidenceHighlight";
import { fieldLabel, useLabels } from "@/lib/labels";
import type { FactUsed } from "@/types/chat";

export function FactChips({ facts }: { facts: FactUsed[] }) {
  const { valueLabel, humanize } = useLabels();
  if (facts.length === 0) {
    return <p className="text-sm text-fg-muted">Chưa nhận diện được dữ kiện nào.</p>;
  }
  return (
    <ul className="flex flex-wrap gap-2">
      {facts.map((fact, index) => (
        <li
          key={`${fact.field}-${index}`}
          className={clsx(
            "max-w-full rounded-lg px-3 py-1.5 text-[13px] break-words",
            factGroup(fact.field).color,
          )}
        >
          <span className="block text-xs text-fg-muted">{fieldLabel(fact.field)}</span>
          <span className="block font-semibold">{valueLabel(fact.value, fact.field)}</span>
          {fact.evidence && <span className="block text-xs text-fg-muted">“{fact.evidence}”</span>}
          {fact.origin === "derived" && fact.derived_from && (
            <span className="block text-xs text-fg-muted">
              Suy ra từ{" "}
              {humanize(fact.derived_from.replace(/\s*\(luật [^)]*\)/, "")).replace(
                /(\d)\.(\d)/g,
                "$1,$2",
              )}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
