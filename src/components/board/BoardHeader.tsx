"use client";

import clsx from "clsx";
import { Search, X } from "lucide-react";
import { useState } from "react";
import type { CardFilter } from "@/lib/board-logic";
import { LABEL_STYLES } from "@/lib/labels";
import { useBoards } from "@/lib/store";
import type { Board } from "@/lib/types";

interface Props {
  board: Board;
  filter: CardFilter;
  onFilterChange: (filter: CardFilter) => void;
}

export function BoardHeader({ board, filter, onFilterChange }: Props) {
  const toggleLabel = (id: string) =>
    onFilterChange({
      ...filter,
      labelIds: filter.labelIds.includes(id)
        ? filter.labelIds.filter((l) => l !== id)
        : [...filter.labelIds, id],
    });

  const active = filter.query !== "" || filter.labelIds.length > 0;

  return (
    <div className="flex flex-col gap-3 px-4 pt-5 pb-4 sm:px-6">
      <BoardTitle board={board} />

      <div className="flex flex-wrap items-center gap-2" role="search">
        <label className="flex h-8 w-60 items-center gap-2 rounded-md border border-ink/12 bg-paper px-2 focus-within:border-cobalt">
          <Search size={15} aria-hidden className="text-ink-faint" />
          <span className="sr-only">Поиск по карточкам</span>
          <input
            type="search"
            value={filter.query}
            onChange={(e) => onFilterChange({ ...filter, query: e.target.value })}
            placeholder="Найти карточку"
            className="min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-ink-faint"
          />
        </label>

        <ul className="flex flex-wrap gap-1.5" aria-label="Фильтр по меткам">
          {board.labels.map((label) => {
            const on = filter.labelIds.includes(label.id);
            return (
              <li key={label.id}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleLabel(label.id)}
                  className={clsx(
                    "flex h-8 items-center gap-1.5 rounded-md border px-2 text-[13px] transition-colors",
                    on ? "border-ink bg-ink text-wall" : "border-ink/12 bg-paper text-ink-soft hover:text-ink",
                  )}
                >
                  <span className={clsx("size-2 rounded-full", LABEL_STYLES[label.color].dot)} aria-hidden />
                  {label.name}
                </button>
              </li>
            );
          })}
        </ul>

        {active && (
          <button
            type="button"
            onClick={() => onFilterChange({ query: "", labelIds: [] })}
            className="flex h-8 items-center gap-1 rounded-md px-2 text-[13px] text-cobalt hover:bg-cobalt/10"
          >
            <X size={14} aria-hidden /> Сбросить фильтр
          </button>
        )}
      </div>
    </div>
  );
}

function BoardTitle({ board }: { board: Board }) {
  const updateBoard = useBoards((s) => s.updateBoard);
  const [editing, setEditing] = useState(false);

  const commit = (value: string) => {
    const title = value.trim();
    if (title && title !== board.title) updateBoard(board.id, { title });
    setEditing(false);
  };

  return (
    <div>
      {editing ? (
        <input
          autoFocus
          defaultValue={board.title}
          maxLength={80}
          aria-label="Название доски"
          onBlur={(e) => commit(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit(e.currentTarget.value);
            if (e.key === "Escape") setEditing(false);
          }}
          className="w-full max-w-xl rounded border border-cobalt bg-paper px-1 font-display text-[22px] leading-tight font-medium outline-none"
        />
      ) : (
        <h1>
          <button
            type="button"
            onClick={() => setEditing(true)}
            title="Переименовать доску"
            className="rounded px-1 text-left font-display text-[22px] leading-tight font-medium hover:bg-ink/5"
          >
            {board.title}
          </button>
        </h1>
      )}
      {board.description && <p className="mt-1 max-w-2xl px-1 text-[14px] text-ink-soft">{board.description}</p>}
    </div>
  );
}
