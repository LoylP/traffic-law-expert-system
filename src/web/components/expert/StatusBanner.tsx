import { CircleSlash, SearchX } from "lucide-react";

import { withCurrencySign } from "@/lib/format";

type StatusBannerProps = {
  status: "unknown" | "out_of_scope";
  reason: string;
  onSuggest?: (text: string) => void;
};

const CONTENT = {
  unknown: {
    icon: SearchX,
    title: "Xin lỗi, chưa đủ căn cứ để kết luận",
    examples: [
      { kind: "Hành vi vi phạm", text: "Tôi đi xe máy vượt đèn đỏ" },
      { kind: "Quá tốc độ", text: "Tôi lái ô tô chạy 75 km/h trên đường giới hạn 60 km/h" },
      { kind: "Nồng độ cồn", text: "Tôi lái ô tô, đo được nồng độ cồn 0,3 mg/l khí thở" },
    ],
  },
  out_of_scope: {
    icon: CircleSlash,
    title: "Xin lỗi, câu hỏi nằm ngoài phạm vi hỗ trợ",
    examples: [
      { kind: "Vi phạm hiện nay", text: "Hôm nay tôi đi xe máy vượt đèn đỏ" },
      { kind: "Có ngày cụ thể", text: "Ngày 10/03/2025 tôi lái ô tô vượt đèn đỏ" },
    ],
  },
};

export function StatusBanner({ status, reason, onSuggest }: StatusBannerProps) {
  const { icon: Icon, title, examples } = CONTENT[status];
  return (
    <section className="space-y-4 rounded-xl border border-line bg-surface p-5 shadow-card">
      <div className="flex gap-2.5">
        <Icon size={22} aria-hidden className="mt-0.5 shrink-0 text-fg-subtle" />
        <div className="min-w-0 space-y-1">
          <h3 className="text-lg leading-snug font-semibold">{title}</h3>
          <p className="text-sm break-words text-fg-muted">{withCurrencySign(reason)}</p>
        </div>
      </div>
      {onSuggest && (
        <div>
          <p className="mb-2 text-[13px] text-fg-subtle">Hệ thống hỗ trợ các câu như:</p>
          <ul className="space-y-2">
            {examples.map(({ kind, text }) => (
              <li key={text}>
                <button
                  type="button"
                  onClick={() => onSuggest(text)}
                  className="w-full rounded-lg border border-line px-3 py-2 text-left text-sm hover:border-accent-line hover:bg-accent-soft"
                >
                  <span className="block text-xs font-semibold text-accent">{kind}</span>
                  {text}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
