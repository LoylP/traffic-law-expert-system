import { BookOpenText, Info, MessageSquarePlus } from "lucide-react";

import { BranchList } from "@/components/expert/BranchList";
import { FollowUpQuestion } from "@/components/expert/FollowUpQuestion";
import { PenaltySummary } from "@/components/expert/PenaltySummary";
import { StatusBanner } from "@/components/expert/StatusBanner";
import { ViolationRows } from "@/components/expert/ViolationRows";
import { Button } from "@/components/ui/Button";
import { Callout } from "@/components/ui/Callout";
import { CopyButton } from "@/components/ui/CopyButton";
import { shortSummary } from "@/lib/explain";
import type { ConsultResponse } from "@/types/chat";

export type ConsultActions = {
  onExplain?: () => void;
  onFollowUp?: () => void;
  onAnswer?: (reply: string) => void;
  onSuggest?: (text: string) => void;
};

type ConsultAnswerProps = ConsultActions & {
  result: ConsultResponse;
  explaining?: boolean;
};

export function ConsultAnswer({
  result,
  explaining = false,
  onExplain,
  onFollowUp,
  onAnswer,
  onSuggest,
}: ConsultAnswerProps) {
  const { status, violations, notes } = result;
  const stopped = status === "unknown" || status === "out_of_scope";
  const branches = result.branches ?? [];
  const asking = status === "need_info";
  const hasCard = !stopped && (!asking || violations.length > 0 || branches.length > 0);

  const actions = (
    <div className="flex flex-wrap gap-2">
      {onExplain && (!stopped || result.explanation.chain.length > 0) && (
        <Button
          variant={explaining ? "primary" : "outline"}
          onClick={onExplain}
          aria-pressed={explaining}
        >
          <BookOpenText size={18} aria-hidden />
          Xem giải thích & căn cứ
        </Button>
      )}
      <CopyButton
        text={result.answer_text}
        ariaLabel="Sao chép câu trả lời"
        className="min-h-9 rounded-xl px-3 text-sm font-medium text-fg-muted hover:bg-surface-2"
      >
        Sao chép
      </CopyButton>
      {onFollowUp && (
        <Button variant="ghost" onClick={onFollowUp}>
          <MessageSquarePlus size={18} aria-hidden />
          Hỏi tiếp
        </Button>
      )}
    </div>
  );

  return (
    <div className="@container space-y-3">
      {stopped && (
        <StatusBanner
          status={status}
          reason={notes[0] ?? result.summary_text}
          onSuggest={onSuggest}
        />
      )}

      {asking && (
        <FollowUpQuestion
          key={result.questions[0]?.rule_id}
          questions={result.questions}
          known={result.explanation.facts_used}
          onAnswer={onAnswer}
        />
      )}

      {hasCard ? (
        <article className="space-y-4 rounded-xl border border-line bg-surface p-5 shadow-card">
          {violations.length > 0 && <PenaltySummary result={result} />}
          {!asking && <p className="whitespace-pre-line">{shortSummary(result.summary_text)}</p>}
          {violations.length > 0 && (
            <div className="border-t border-line">
              <ViolationRows violations={violations} chain={result.explanation.chain} />
            </div>
          )}
          {branches.length > 0 && (
            <BranchList branches={branches} dependsOn={result.depends_on ?? []} />
          )}
          {actions}
          <p className="border-t border-line pt-3 text-xs text-fg-subtle">
            Kết quả mang tính tham khảo, không thay thế quyết định xử phạt của cơ quan có thẩm
            quyền.
          </p>
        </article>
      ) : (
        actions
      )}

      {!stopped &&
        notes.map((note) => (
          <Callout key={note} icon={Info}>
            {note}
          </Callout>
        ))}
    </div>
  );
}
