// Plain wording for the explanation trace. Presentation only: every value comes
// from the /consult response.

import { citationChip, withCurrencySign } from "@/lib/format";
import { fieldLabel } from "@/lib/labels";
import type { ConsultViolation, TraceStep } from "@/types/chat";

type Labels = {
  idLabel: (id: string) => string;
  valueLabel: (value: unknown, field?: string) => string;
  humanize: (text: string) => string;
};

const list = (value: unknown): string[] =>
  Array.isArray(value) ? value.map(String) : value ? [String(value)] : [];

/** The server summary without the sentences the card already shows as chips and footnote. */
export function shortSummary(text: string): string {
  return withCurrencySign(
    text
      .split(/(?<=\.)\s+/)
      .filter((s) => !/^(Căn cứ:|Đây là mức đề xuất|Mức đề xuất chỉ mang tính)/.test(s))
      .join(" "),
  );
}

/** A short name for a violation: the behaviour that the rules matched, else its wording. */
export function violationName(
  violation: ConsultViolation,
  chain: TraceStep[],
  { idLabel }: Labels,
): string {
  const classified = (citationId: string) =>
    chain.find((s) => s.type === "classify" && s.produced.violation === citationId);
  let step = classified(violation.citation_id);
  let extra: string[] = [];
  if (!step) {
    for (const escalation of chain) {
      const moved = escalation.produced.escalated as { from?: string[]; to?: string } | undefined;
      if (moved?.to !== violation.citation_id) continue;
      step = moved.from?.map(classified).find(Boolean);
      extra = list(escalation.matched_facts.consequence);
    }
  }
  const acts = list(step?.matched_facts.has_act);
  if (acts.length === 0) return violation.description.replace(/[\s;.]+$/, "");
  const context = [...list(step?.matched_facts.has_context), ...extra];
  return [acts.map(idLabel).join(", "), ...context.map(idLabel)].join(" · ");
}

const COMPARISONS: Record<string, string> = { ">": "trên", "≥": "từ", "<": "dưới", "≤": "đến" };
const MEASURES = ["bac_breath_mg_l", "bac_blood_mg_100ml", "speed_over_kmh"];

/** "> 0.25 và ≤ 0.4" -> "trên 0,25 và đến 0,4" */
function plainCondition(text: string): string {
  return text
    .replace(/[>≥<≤]/g, (sign) => COMPARISONS[sign])
    .replace(/(\d)\.(\d)/g, "$1,$2");
}

/** One reasoning step as a sentence. */
export function stepSentence(step: TraceStep, labels: Labels): string {
  const { idLabel, valueLabel, humanize } = labels;
  const { matched_facts: matched, produced } = step;
  const fallback = withCurrencySign(
    humanize(step.explain ?? step.source ?? "Áp dụng luật suy luận."),
  ).replace(/\bband tốc độ\b/g, "mức vượt tốc độ");

  if (step.type === "derive") {
    if ("speed_over_kmh" in produced && "actual_speed_kmh" in matched) {
      return `Chạy ${valueLabel(matched.actual_speed_kmh, "actual_speed_kmh")}, giới hạn ${valueLabel(
        matched.speed_limit_kmh,
        "speed_limit_kmh",
      )} → vượt ${valueLabel(produced.speed_over_kmh, "speed_over_kmh")}`;
    }
    const measure = MEASURES.find((key) => key in matched);
    const contexts = list(produced.contexts);
    const condition = /[>≥<≤]|trên|đến|dưới/.exec(step.explain ?? "");
    if (measure && contexts.length && condition) {
      const range = (step.explain ?? "").split("→")[0].slice(condition.index);
      const unit = measure === "speed_over_kmh" ? /\s*km\/h/ : /\s*mg\/(l|100 ?ml)[^→]*$/;
      return `${valueLabel(matched[measure], measure)}: ${plainCondition(
        range.replace(unit, "").trim(),
      )} → ${contexts.map(idLabel).join(", ")}`;
    }
    return fallback;
  }
  if (step.type === "classify" && typeof produced.violation === "string") {
    const facts = [
      ...list(matched.vehicle_class),
      ...list(matched.has_act),
      ...list(matched.has_context),
    ].map(idLabel);
    return `${facts.join(" + ")} → áp dụng ${citationChip(produced.violation)}`;
  }
  const moved = produced.escalated as { from?: string[]; to?: string } | undefined;
  if (step.type === "escalate" && moved?.to) {
    const reasons = [...list(matched.consequence), ...list(matched.has_context)].map(idLabel);
    const cause = reasons.length ? `Do ${reasons.join(", ")}` : "Có tình tiết nặng hơn";
    return `${cause} → chuyển từ ${(moved.from ?? []).map(citationChip).join(", ")} sang ${citationChip(moved.to)}`;
  }
  if (step.type === "ask") {
    const field = produced.missing_slot ?? produced.question ?? produced.field;
    if (!step.explain && typeof field === "string") {
      return `Thiếu dữ kiện “${fieldLabel(field)}” → cần hỏi thêm`;
    }
  }
  return fallback;
}
