"use client";

import clsx from "clsx";
import { Info } from "lucide-react";
import { useState } from "react";

import { FineRangeBar } from "@/components/expert/FineRangeBar";
import { PenaltySteps } from "@/components/expert/PenaltySteps";
import { Badge } from "@/components/ui/Badge";
import { Callout } from "@/components/ui/Callout";
import { CopyButton } from "@/components/ui/CopyButton";
import { violationName } from "@/lib/explain";
import { citationFull, citationShort, formatMoney, sanctionLabel } from "@/lib/format";
import { useLabels } from "@/lib/labels";
import type { ConsultResponse, ConsultViolation } from "@/types/chat";

function LegalText({ citationId, text }: { citationId: string; text: string | null }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="space-y-1">
      <blockquote className="rounded-r-lg border-l-3 border-accent-line bg-surface-2 px-3 py-2 text-[13px] break-words text-fg-muted">
        <p className={clsx("whitespace-pre-line", !expanded && "line-clamp-3")}>
          {text ?? "Không tìm thấy nguyên văn."}
        </p>
      </blockquote>
      <div className="flex items-center justify-between">
        {text ? (
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((value) => !value)}
            className="rounded text-xs font-semibold text-accent"
          >
            {expanded ? "Thu gọn" : "Xem đầy đủ"}
          </button>
        ) : (
          <span />
        )}
        <CopyButton
          text={citationFull(citationId)}
          ariaLabel={`Sao chép trích dẫn ${citationFull(citationId)}`}
          className="rounded-lg px-2 py-1 text-xs text-fg-subtle hover:bg-surface-2 hover:text-fg"
        >
          Trích dẫn
        </CopyButton>
      </div>
    </div>
  );
}

function ViolationBasis({
  violation,
  result,
}: {
  violation: ConsultViolation;
  result: ConsultResponse;
}) {
  const labels = useLabels();
  // Circumstances are weighed once for the whole incident.
  const circumstances = [
    ...result.aggravating.map((id) => ({ id, tone: "bad" as const, kind: "Tăng nặng" })),
    ...result.mitigating.map((id) => ({ id, tone: "good" as const, kind: "Giảm nhẹ" })),
  ];

  return (
    <article className="space-y-3 rounded-xl border border-line p-4">
      <header>
        <h3 className="text-sm font-bold text-accent">{citationShort(violation.citation_id)}</h3>
        <p className="text-sm font-medium break-words">
          {violationName(violation, result.explanation.chain, labels)}
        </p>
      </header>
      <LegalText
        citationId={violation.citation_id}
        text={violation.legal_text ?? violation.description}
      />
      {violation.fine_range ? (
        <FineRangeBar
          range={violation.fine_range}
          recommended={violation.recommended_fine}
          allowed={violation.allowed_range_after_circumstances}
        />
      ) : (
        <p className="text-sm text-fg-muted">
          Không có khung phạt tiền. Mức đề xuất: {formatMoney(violation.recommended_fine)}.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Badge tone={violation.points_deducted > 0 ? "danger" : "neutral"}>
          {violation.points_deducted > 0
            ? `Trừ ${violation.points_deducted} điểm GPLX`
            : "Không trừ điểm"}
        </Badge>
        {violation.sanctions.map((sanction, index) => (
          <Badge key={index} tone="danger">
            {sanctionLabel(sanction)}
          </Badge>
        ))}
        {circumstances.map(({ id, tone, kind }) => (
          <Badge key={id} tone={tone}>
            {kind}: {labels.idLabel(id)}
          </Badge>
        ))}
        {circumstances.length === 0 && <Badge>Không có tình tiết tăng nặng, giảm nhẹ</Badge>}
      </div>
      {violation.org_rule_applied && (
        <p className="text-xs text-warn-fg">
          Khung đối với tổ chức được tạm tính bằng 2 lần khung cá nhân, cần đối chiếu NĐ 168/2024.
        </p>
      )}
      {violation.points_conditional.map((item) => (
        <Callout key={`${item.source}-${item.points}`} icon={Info}>
          Điểm trừ có điều kiện (chưa tự áp dụng): trừ {item.points} điểm GPLX nếu “
          {item.condition}” ({citationShort(item.source)}).
        </Callout>
      ))}
    </article>
  );
}

function Totals({ result }: { result: ConsultResponse }) {
  const { violations, total_points_deducted: points } = result;
  const deducting = violations.filter((v) => v.points_deducted > 0).length;
  return (
    <section aria-label="Tổng hợp" className="space-y-2 rounded-xl bg-accent-soft p-4 tabular-nums">
      {violations.length > 1 && (
        <p className="text-[13px] break-words text-fg-muted">
          {violations.map((v) => formatMoney(v.recommended_fine)).join(" + ")}
        </p>
      )}
      <p className="flex flex-wrap items-baseline justify-between gap-2 text-sm font-semibold">
        {result.status === "need_info" ? "Tổng tiền tạm tính" : "Tổng tiền đề xuất"}
        <span className="text-2xl font-bold text-highlight">
          {formatMoney(result.total_recommended_fine)}
        </span>
      </p>
      <p className="flex flex-wrap items-baseline justify-between gap-2 text-sm font-semibold">
        Điểm GPLX bị trừ{deducting > 1 && " (lấy mức cao nhất)"}
        <span className="text-2xl font-bold text-highlight">{points}</span>
      </p>
    </section>
  );
}

export function LegalBasis({ result }: { result: ConsultResponse }) {
  const { violations, explanation } = result;
  const shown = new Set(violations.map((v) => v.citation_id));
  const others = explanation.legal_citations.filter((c) => !shown.has(c.citation_id));

  return (
    <div className="space-y-4">
      {violations.length === 0 && (
        <p className="text-sm text-fg-muted">Chưa có vi phạm nào được kết luận.</p>
      )}
      {violations.map((violation) => (
        <ViolationBasis key={violation.citation_id} violation={violation} result={result} />
      ))}
      {others.map((citation) => (
        <section key={citation.citation_id} className="space-y-2">
          <h3 className="text-sm font-semibold">Căn cứ khác: {citation.label}</h3>
          <LegalText citationId={citation.citation_id} text={citation.text} />
        </section>
      ))}
      {violations.length > 0 && <Totals result={result} />}
      {explanation.penalty_calc.length > 0 && (
        <details>
          <summary className="text-[13px] font-semibold text-accent">Chi tiết phép tính</summary>
          <div className="pt-3">
            <PenaltySteps lines={explanation.penalty_calc} />
          </div>
        </details>
      )}
    </div>
  );
}
