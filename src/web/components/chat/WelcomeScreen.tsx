import { SuggestionGrid } from "@/components/expert/SuggestionGrid";

export function WelcomeScreen({ onPick }: { onPick: (text: string) => void }) {
  return (
    <div className="@container flex min-h-full flex-col justify-center gap-8 py-8">
      <div className="space-y-2 text-center">
        <h2 className="text-2xl font-bold text-balance text-accent sm:text-3xl">
          Tra cứu mức phạt giao thông
        </h2>
        <p className="text-balance text-fg-muted">
          Mô tả tình huống để biết lỗi, mức phạt và căn cứ theo NĐ 168/2024.
        </p>
      </div>
      <SuggestionGrid onPick={onPick} />
    </div>
  );
}
