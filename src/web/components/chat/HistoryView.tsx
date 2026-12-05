"use client";

import { ArrowLeft, History, Search, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { ErrorNotice } from "@/components/chat/ErrorNotice";
import { LegacyResults } from "@/components/chat/LegacyResults";
import { ConsultAnswer } from "@/components/expert/ConsultAnswer";
import { ExplanationPanel } from "@/components/expert/ExplanationPanel";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { Badge } from "@/components/ui/Badge";
import { Button, IconButton } from "@/components/ui/Button";
import { DeleteButton } from "@/components/ui/DeleteButton";
import { Sheet } from "@/components/ui/Sheet";
import { consultRecordOf, fetchHistory } from "@/lib/api";
import { turnsFromHistory } from "@/lib/cases";
import { scheduleDelete, useDeletion } from "@/lib/deletion";
import {
  AGE_GROUPS,
  ageGroup,
  formatDateTime,
  formatMoney,
  parseServerTime,
} from "@/lib/format";
import { useAllowDelete } from "@/lib/hooks";
import type { ConsultStatus, HistoryItem, LegacyMode, SearchResult } from "@/types/chat";

const FILTERS = [
  { value: "all", label: "Tất cả" },
  { value: "consult", label: "Tư vấn" },
  { value: "hybrid", label: "Tra cứu hybrid" },
  { value: "llm", label: "Tra cứu LLM" },
] as const;

type Filter = (typeof FILTERS)[number]["value"];

const STATUS_LABELS: Record<ConsultStatus, string> = {
  answered: "Đã kết luận",
  need_info: "Cần bổ sung",
  unknown: "Chưa đủ căn cứ",
  out_of_scope: "Ngoài phạm vi",
};

const modeLabel = (type: string) => FILTERS.find((f) => f.value === type)?.label ?? type;

/** One row of the page: a consultation session, or a single older search. */
type Entry = {
  key: string;
  type: string;
  sessionId: string | null;
  title: string;
  /** Newest first. */
  items: HistoryItem[];
};

function toEntries(history: HistoryItem[]): Entry[] {
  const entries: Entry[] = [];
  const sessions = new Map<string, Entry>();
  // /history is newest first, so entries are ordered by their latest record.
  for (const item of history) {
    const sessionId = consultRecordOf(item)?.session_id ?? null;
    const known = sessionId ? sessions.get(sessionId) : undefined;
    if (known) {
      known.items.push(item);
      known.title = item.original_query; // the first question names the session
      continue;
    }
    const entry: Entry = {
      key: sessionId ?? `record-${item.id}`,
      type: item.api_type,
      sessionId,
      title: item.original_query,
      items: [item],
    };
    if (sessionId) sessions.set(sessionId, entry);
    entries.push(entry);
  }
  return entries;
}

function SessionDetail({ sessionId, items }: { sessionId: string; items: HistoryItem[] }) {
  const [explained, setExplained] = useState<string | null>(null);
  const turns = turnsFromHistory(sessionId, items);
  const messages: string[] = [];
  return (
    <div className="space-y-4 px-4 pb-6">
      {turns.map((turn) => {
        if (turn.kind === "user") {
          messages.push(turn.text);
          return (
            <p
              key={turn.id}
              className="ml-auto w-fit max-w-[88%] rounded-2xl rounded-br-md bg-primary px-4 py-2.5 break-words whitespace-pre-wrap text-primary-fg"
            >
              {turn.text}
            </p>
          );
        }
        if (turn.kind === "consult") {
          const open = explained === turn.id;
          return (
            <div key={turn.id} className="space-y-3">
              <ConsultAnswer
                result={turn.result}
                explaining={open}
                onExplain={() => setExplained(open ? null : turn.id)}
              />
              {open && (
                <div className="overflow-hidden rounded-xl border border-line">
                  <ExplanationPanel result={turn.result} messages={[...messages]} />
                </div>
              )}
            </div>
          );
        }
        return turn.kind === "archived" ? (
          <p key={turn.id} className="whitespace-pre-line">
            {turn.text}
          </p>
        ) : null;
      })}
    </div>
  );
}

function Detail({ entry }: { entry: Entry }) {
  if (entry.sessionId) return <SessionDetail sessionId={entry.sessionId} items={entry.items} />;
  const [item] = entry.items;
  const mode: LegacyMode = item.api_type === "llm" ? "llm" : "hybrid";
  const results = item.results as SearchResult[];
  return (
    <div className="px-4 pb-6">
      <LegacyResults
        response={{
          success: true,
          api_type: mode,
          original_query: item.original_query,
          processed_query: item.processed_query,
          results,
          best_result: results[0] ?? null,
        }}
      />
    </div>
  );
}

function HistoryRow({
  entry,
  onOpen,
  onDelete,
}: {
  entry: Entry;
  onOpen: () => void;
  onDelete?: () => void;
}) {
  const [latest] = entry.items;
  const record = consultRecordOf(latest);
  return (
    <li className="group flex items-center gap-1 rounded-xl border border-line bg-surface pr-2 shadow-card hover:border-accent-line">
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 space-y-1 p-4 text-left">
        <span className="block truncate font-medium">{entry.title}</span>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-fg-subtle tabular-nums">
          <span>{formatDateTime(parseServerTime(latest.created_at))}</span>
          {record ? (
            <>
              <Badge tone={record.status === "answered" ? "accent" : "neutral"}>
                {STATUS_LABELS[record.status] ?? record.status}
              </Badge>
              {entry.items.length > 1 && <span>{entry.items.length} lượt</span>}
              {record.total_recommended_fine > 0 && (
                <strong className="text-base font-bold text-highlight">
                  {formatMoney(record.total_recommended_fine)}
                </strong>
              )}
            </>
          ) : (
            <Badge>{modeLabel(entry.type)}</Badge>
          )}
        </span>
      </button>
      {onDelete && <DeleteButton title={entry.title} onDelete={onDelete} />}
    </li>
  );
}

export function HistoryView() {
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [selected, setSelected] = useState<Entry | null>(null);
  const allowDelete = useAllowDelete();
  const { hidden, revision } = useDeletion();

  const load = useCallback(() => {
    fetchHistory()
      .then((data) => {
        setItems(data);
        setState("ready");
      })
      .catch((reason: Error) => {
        setError(reason.message);
        setState("error");
      });
  }, []);

  useEffect(load, [load, revision]);

  const needle = query.trim().toLocaleLowerCase("vi");
  const visible = toEntries(items).filter(
    (entry) =>
      !(entry.sessionId && hidden.has(entry.sessionId)) &&
      (filter === "all" || entry.type === filter) &&
      entry.items.some((item) => item.original_query.toLocaleLowerCase("vi").includes(needle)),
  );
  const groups = AGE_GROUPS.map((name) => ({
    name,
    entries: visible.filter(
      (entry) => ageGroup(parseServerTime(entry.items[0].created_at)) === name,
    ),
  })).filter((group) => group.entries.length > 0);

  return (
    <div className="min-h-dvh">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-14 max-w-3xl items-center gap-2 px-2 sm:px-4">
          <Link
            href="/"
            aria-label="Quay lại trang tư vấn"
            className="flex size-10 items-center justify-center rounded-xl text-fg-muted hover:bg-surface-2"
          >
            <ArrowLeft size={18} aria-hidden />
          </Link>
          <h1 className="flex-1 font-semibold">Lịch sử tra cứu</h1>
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-5 px-4 py-8">
        <label className="flex min-h-11 items-center gap-2 rounded-xl border border-line-strong bg-surface px-3 focus-within:outline-2 focus-within:outline-accent">
          <Search size={18} aria-hidden className="text-fg-subtle" />
          <span className="sr-only">Tìm trong lịch sử</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Tìm theo nội dung câu hỏi"
            className="min-w-0 flex-1 bg-transparent py-2 outline-none"
          />
        </label>
        <div role="group" aria-label="Lọc theo chế độ" className="flex flex-wrap gap-2">
          {FILTERS.map((option) => (
            <Button
              key={option.value}
              variant={filter === option.value ? "primary" : "outline"}
              aria-pressed={filter === option.value}
              onClick={() => setFilter(option.value)}
              className="rounded-full"
            >
              {option.label}
            </Button>
          ))}
        </div>

        {state === "loading" && (
          <div role="status" className="space-y-3">
            <span className="sr-only">Đang tải lịch sử…</span>
            {[0, 1, 2].map((row) => (
              <div key={row} className="h-20 animate-pulse rounded-xl bg-surface-2" />
            ))}
          </div>
        )}
        {state === "error" && (
          <ErrorNotice
            message={error}
            onRetry={() => {
              setState("loading");
              load();
            }}
          />
        )}
        {state === "ready" && visible.length === 0 && (
          <div className="py-12 text-center text-fg-muted">
            <History size={32} aria-hidden className="mx-auto mb-2 text-fg-subtle" />
            {items.length ? "Không có bản ghi phù hợp." : "Chưa có lịch sử."}
          </div>
        )}
        {state === "ready" &&
          groups.map(({ name, entries }) => (
            <section key={name} className="space-y-2">
              <h2 className="text-xs font-semibold text-fg-subtle">{name}</h2>
              <ul className="space-y-2">
                {entries.map((entry) => {
                  const { sessionId } = entry;
                  return (
                    <HistoryRow
                      key={entry.key}
                      entry={entry}
                      onOpen={() => setSelected(entry)}
                      onDelete={
                        allowDelete && sessionId ? () => scheduleDelete(sessionId) : undefined
                      }
                    />
                  );
                })}
              </ul>
            </section>
          ))}
      </main>

      <Sheet
        open={selected !== null}
        onClose={() => setSelected(null)}
        side="center"
        label="Kết quả đã lưu"
      >
        {selected && (
          <>
            <div className="flex items-start gap-2 border-b border-line px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs text-fg-subtle">Chỉ xem · {modeLabel(selected.type)}</p>
                <h2 className="truncate font-semibold">{selected.title}</h2>
              </div>
              <IconButton label="Đóng" onClick={() => setSelected(null)}>
                <X size={18} aria-hidden />
              </IconButton>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto bg-bg pt-4">
              <Detail key={selected.key} entry={selected} />
            </div>
          </>
        )}
      </Sheet>
    </div>
  );
}
