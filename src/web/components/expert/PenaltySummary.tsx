import { Badge } from "@/components/ui/Badge";
import { formatMoney, sanctionLabel } from "@/lib/format";
import type { ConsultResponse } from "@/types/chat";

export function PenaltySummary({ result }: { result: ConsultResponse }) {
  const provisional = result.status === "need_info";
  const points = result.total_points_deducted;

  return (
    <section aria-label="Tổng hợp mức phạt">
      <p className="text-[13px] text-fg-subtle">
        {provisional ? "Tổng tiền phạt tạm tính" : "Tổng tiền phạt đề xuất"}
      </p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="text-4xl leading-tight font-bold text-highlight tabular-nums">
          {formatMoney(result.total_recommended_fine)}
        </p>
        <div className="flex flex-wrap gap-2">
          <Badge tone={points > 0 ? "danger" : "neutral"} className="px-3 py-1 text-[13px]">
            {points > 0 ? `Trừ ${points} điểm GPLX` : "Không trừ điểm GPLX"}
          </Badge>
          {result.sanctions.map((sanction, index) => (
            <Badge key={index} tone="danger" className="px-3 py-1 text-[13px]">
              {sanctionLabel(sanction)}
            </Badge>
          ))}
        </div>
      </div>
    </section>
  );
}
