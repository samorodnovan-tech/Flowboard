"use client";

import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import clsx from "clsx";
import { GripVertical, MoreHorizontal, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { wipStatus } from "@/lib/board-logic";
import { useBoards } from "@/lib/store";
import type { Card, Column, Label } from "@/lib/types";
import { SortableCard } from "./SortableCard";

interface Props {
  column: Column;
  cards: Card[];
  /** Всего карточек в колонке без учёта фильтра — для WIP-лимита. */
  totalCount: number;
  labels: Label[];
  dragDisabled: boolean;
  readOnly?: boolean;
  onOpenCard: (cardId: string) => void;
}

const WIP_HEADER = {
  none: "",
  ok: "",
  full: "bg-signal-soft",
  over: "bg-signal text-[#3d2d00]",
} as const;

export function ColumnLane({ column, cards, totalCount, labels, dragDisabled, readOnly, onOpenCard }: Props) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: column.id,
    data: { type: "column" },
    disabled: dragDisabled,
  });

  const status = wipStatus(totalCount, column.wipLimit);

  return (
    <section
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      aria-label={column.title}
      data-column-id={column.id}
      className={clsx(
        "flex max-h-full w-[min(320px,calc(100vw-48px))] shrink-0 snap-start flex-col rounded-lg bg-wall-deep/70 sm:w-[288px]",
        isDragging && "opacity-40",
      )}
    >
      <header
        className={clsx(
          "flex items-center gap-1 rounded-t-lg px-2 pt-2 pb-1.5 transition-colors",
          WIP_HEADER[status],
          status === "over" && "rounded-b-none",
        )}
      >
        <button
          ref={setActivatorNodeRef}
          type="button"
          {...attributes}
          {...listeners}
          aria-label={`Переместить колонку «${column.title}»`}
          className="cursor-grab rounded p-1 text-ink-faint hover:text-ink active:cursor-grabbing disabled:cursor-default disabled:opacity-40"
          disabled={dragDisabled}
        >
          <GripVertical size={15} aria-hidden />
        </button>
        {readOnly ? (
          <h2 className="min-w-0 flex-1 truncate px-1 py-0.5 text-[14px] font-semibold">{column.title}</h2>
        ) : (
          <ColumnTitle column={column} />
        )}
        <WipCounter count={totalCount} limit={column.wipLimit} status={status} />
        {!readOnly && <ColumnMenu column={column} />}
      </header>

      {status === "over" && (
        <p className="bg-signal px-3 pb-2 text-[12px] leading-tight text-[#3d2d00]">
          Лимит превышен. Сначала доведите до конца то, что уже в работе.
        </p>
      )}

      <SortableContext items={cards.map((c) => c.id)} strategy={verticalListSortingStrategy}>
        <ol className="flex min-h-12 flex-col gap-2 overflow-y-auto px-2 pt-1 pb-2">
          {cards.map((card) => (
            <SortableCard key={card.id} card={card} labels={labels} disabled={dragDisabled} onOpen={onOpenCard} />
          ))}
          {cards.length === 0 && (
            <li className="rounded-md border border-dashed border-ink/15 px-3 py-4 text-center text-[12px] text-ink-faint">
              {totalCount > 0 ? "Под фильтр ничего не подходит" : readOnly ? "Пока пусто" : "Перетащите карточку сюда"}
            </li>
          )}
        </ol>
      </SortableContext>

      {readOnly ? <div className="h-2" /> : <AddCard columnId={column.id} />}
    </section>
  );
}

function WipCounter({ count, limit, status }: { count: number; limit: number | null; status: string }) {
  return (
    <span
      className={clsx(
        "ml-auto shrink-0 rounded px-1.5 py-0.5 text-[12px] tabular-nums",
        status === "none" || status === "ok" ? "text-ink-soft" : "font-semibold",
      )}
      title={limit ? `Карточек: ${count}, лимит: ${limit}` : `Карточек: ${count}`}
    >
      {limit ? `${count} / ${limit}` : count}
    </span>
  );
}

function ColumnTitle({ column }: { column: Column }) {
  const updateColumn = useBoards((s) => s.updateColumn);
  const [editing, setEditing] = useState(false);

  if (!editing) {
    return (
      <h2 className="min-w-0 flex-1">
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="w-full truncate rounded px-1 py-0.5 text-left text-[14px] font-semibold hover:bg-ink/5"
          title="Переименовать колонку"
        >
          {column.title}
        </button>
      </h2>
    );
  }

  const commit = (value: string) => {
    const title = value.trim();
    if (title && title !== column.title) updateColumn(column.id, { title });
    setEditing(false);
  };

  return (
    <input
      autoFocus
      defaultValue={column.title}
      aria-label="Название колонки"
      maxLength={60}
      onBlur={(e) => commit(e.currentTarget.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit(e.currentTarget.value);
        if (e.key === "Escape") setEditing(false);
      }}
      className="min-w-0 flex-1 rounded border border-cobalt bg-paper px-1 py-0.5 text-[14px] font-semibold outline-none"
    />
  );
}

function ColumnMenu({ column }: { column: Column }) {
  const { updateColumn, deleteColumn } = useBoards.getState();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label={`Настройки колонки «${column.title}»`}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="rounded p-1 text-ink-soft hover:bg-ink/5 hover:text-ink"
      >
        <MoreHorizontal size={16} aria-hidden />
      </button>
      {open && (
        <div className="absolute top-full right-0 z-20 mt-1 w-56 rounded-md border border-ink/10 bg-paper p-3 shadow-lift">
          <label className="block text-[13px] font-medium" htmlFor={`wip-${column.id}`}>
            Лимит карточек
          </label>
          <p className="mb-2 text-[12px] text-ink-soft">Пусто — без лимита</p>
          <input
            id={`wip-${column.id}`}
            type="number"
            min={1}
            max={99}
            inputMode="numeric"
            defaultValue={column.wipLimit ?? ""}
            onChange={(e) => {
              const n = parseInt(e.currentTarget.value, 10);
              updateColumn(column.id, { wipLimit: Number.isFinite(n) && n > 0 ? n : null });
            }}
            className="w-full rounded border border-ink/15 bg-wall px-2 py-1 text-[14px]"
          />
          <button
            type="button"
            onClick={() => {
              const count = column.cardIds.length;
              const message = count
                ? `Удалить колонку «${column.title}» вместе с карточками (${count})?`
                : `Удалить колонку «${column.title}»?`;
              if (window.confirm(message)) deleteColumn(column.id);
            }}
            className="mt-3 flex w-full items-center gap-2 rounded px-2 py-1.5 text-[13px] text-alarm hover:bg-alarm-soft"
          >
            <Trash2 size={14} aria-hidden /> Удалить колонку
          </button>
        </div>
      )}
    </div>
  );
}

function AddCard({ columnId }: { columnId: string }) {
  const addCard = useBoards((s) => s.addCard);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mx-2 mb-2 flex items-center gap-1.5 rounded-md px-2 py-1.5 text-[13px] text-ink-soft hover:bg-ink/5 hover:text-ink"
      >
        <Plus size={15} aria-hidden /> Добавить карточку
      </button>
    );
  }

  const submit = () => {
    if (title.trim()) addCard(columnId, title);
    setTitle("");
  };

  return (
    <form
      className="px-2 pb-2"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <textarea
        autoFocus
        rows={2}
        value={title}
        maxLength={200}
        placeholder="Что нужно сделать?"
        aria-label="Название новой карточки"
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            submit();
          }
          if (e.key === "Escape") setOpen(false);
        }}
        className="block w-full resize-none rounded-md border border-cobalt bg-paper px-3 py-2 text-[14px] shadow-card outline-none"
      />
      <div className="mt-2 flex gap-2">
        <button
          type="submit"
          className="rounded-md bg-cobalt px-3 py-1.5 text-[13px] font-medium text-on-cobalt hover:bg-cobalt-deep"
        >
          Добавить
        </button>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setTitle("");
          }}
          className="rounded-md px-3 py-1.5 text-[13px] text-ink-soft hover:bg-ink/5"
        >
          Отмена
        </button>
      </div>
    </form>
  );
}
