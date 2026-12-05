"use client";

import clsx from "clsx";
import { BadgeAlert, BadgeCheck, X } from "lucide-react";
import { useId, useState, type KeyboardEvent } from "react";

import { EvidenceHighlight } from "@/components/expert/EvidenceHighlight";
import { FactChips } from "@/components/expert/FactChips";
import { LegalBasis } from "@/components/expert/LegalBasis";
import { ReasoningTimeline } from "@/components/expert/ReasoningTimeline";
import { Badge } from "@/components/ui/Badge";
import { IconButton } from "@/components/ui/Button";
import type { ConsultResponse, Explanation } from "@/types/chat";

const TABS = ["Dữ kiện nhận diện", "Chuỗi suy luận", "Căn cứ & cách tính"] as const;

function Faithfulness({ explanation }: { explanation: Explanation }) {
  if (explanation.legal_citations.length === 0) return <Badge>Chưa có trích dẫn</Badge>;
  return explanation.faithfulness_ok ? (
    <Badge tone="good">
      <BadgeCheck size={14} aria-hidden />
      Trích dẫn khớp chuỗi suy luận
    </Badge>
  ) : (
    <Badge tone="warn">
      <BadgeAlert size={14} aria-hidden />
      Trích dẫn chưa khớp chuỗi suy luận
    </Badge>
  );
}

type ExplanationPanelProps = {
  result: ConsultResponse;
  /** What the user typed in this case, for evidence highlighting. */
  messages: string[];
  onClose?: () => void;
};

export function ExplanationPanel({ result, messages, onClose }: ExplanationPanelProps) {
  const [tab, setTab] = useState(0);
  const id = useId();
  const { explanation } = result;

  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (tab + step + TABS.length) % TABS.length;
    setTab(next);
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-start justify-between gap-2 px-4 pt-3 pb-2">
        <div className="space-y-1">
          <h2 className="text-base font-semibold">Giải thích kết quả</h2>
          <Faithfulness explanation={explanation} />
        </div>
        {onClose && (
          <IconButton label="Đóng phần giải thích" onClick={onClose}>
            <X size={18} aria-hidden />
          </IconButton>
        )}
      </div>
      <div role="tablist" onKeyDown={move} className="flex border-b border-line px-2">
        {TABS.map((name, index) => (
          <button
            key={name}
            type="button"
            role="tab"
            id={`${id}-tab-${index}`}
            aria-selected={tab === index}
            aria-controls={`${id}-panel`}
            tabIndex={tab === index ? 0 : -1}
            onClick={() => setTab(index)}
            className={clsx(
              "-mb-px flex-1 border-b-2 px-1 py-2 text-[13px] font-semibold",
              tab === index
                ? "border-accent text-accent"
                : "border-transparent text-fg-subtle hover:text-fg",
            )}
          >
            {name}
          </button>
        ))}
      </div>
      <div
        key={tab}
        role="tabpanel"
        id={`${id}-panel`}
        aria-labelledby={`${id}-tab-${tab}`}
        tabIndex={0}
        className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4"
      >
        {tab === 0 && (
          <>
            <EvidenceHighlight messages={messages} facts={explanation.facts_used} />
            <FactChips facts={explanation.facts_used} />
          </>
        )}
        {tab === 1 && <ReasoningTimeline steps={explanation.chain} />}
        {tab === 2 && <LegalBasis result={result} />}
      </div>
    </div>
  );
}
