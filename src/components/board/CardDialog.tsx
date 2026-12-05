"use client";

import clsx from "clsx";
import { Check, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { checklistProgress } from "@/lib/board-logic";
import { LABEL_STYLES } from "@/lib/labels";
import { useBoards } from "@/lib/store";
import type { Board } from "@/lib/types";
import { CardDiscussion } from "./CardDiscussion";

interface Props {
  cardId: string;
  board: Board;
  readOnly?: boolean;
  onClose: () => void;
}

export function CardDialog({ cardId, board, readOnly = false, onClose }: Props) {
  const card = useBoards((s) => s.cards[cardId]);
  const column = useBoards((s) => (card ? s.columns[card.columnId] : undefined));
  const { updateCard, deleteCard, toggleCardLabel, addChecklistItem, toggleChecklistItem, removeChecklistItem } =
    useBoards.getState();
  const ref = useRef<HTMLDialogElement>(null);
  const [newItem, setNewItem] = useState("");

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  if (!card) return null;
  const { done, total } = checklistProgress(card);

  const toggleLabel = (id: string) => toggleCardLabel(card.id, id);

  const addItem = () => {
    if (!newItem.trim()) return;
    addChecklistItem(card.id, newItem);
    setNewItem("");
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby="card-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) ref.current?.close();
      }}
      className="m-auto w-[min(640px,calc(100vw-24px))] rounded-xl bg-paper p-0 text-ink shadow-lift backdrop:backdrop-blur-[1px]"
    >
      <div className="flex flex-col gap-5 p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="mb-1 text-[13px] text-ink-soft">В колонке «{column?.title}»</p>
            <textarea
              id="card-title"
              readOnly={readOnly}
              defaultValue={card.title}
              rows={1}
              maxLength={200}
              aria-label="Название карточки"
              onBlur={(e) => {
                const title = e.currentTarget.value.trim();
                if (title && title !== card.title) updateCard(card.id, { title });
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  e.currentTarget.blur();
                }
              }}
              className="field-sizing-content w-full resize-none rounded bg-transparent px-1 -mx-1 font-display text-[19px] leading-snug font-medium outline-none focus:bg-wall"
            />
          </div>
          <button
            type="button"
            onClick={() => ref.current?.close()}
            aria-label="Закрыть"
            className="rounded-md p-1.5 text-ink-soft hover:bg-ink/5 hover:text-ink"
          >
            <X size={18} aria-hidden />
          </button>
        </div>

        <fieldset disabled={readOnly} className="contents">
          <fieldset>
            <legend className="mb-2 text-[13px] font-semibold">Метки</legend>
            <div className="flex flex-wrap gap-1.5">
              {board.labels.map((label) => {
                const on = card.labelIds.includes(label.id);
                return (
                  <button
                    key={label.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggleLabel(label.id)}
                    className={clsx(
                      "flex items-center gap-1 rounded px-2 py-1 text-[13px] font-medium ring-ink transition",
                      LABEL_STYLES[label.color].chip,
                      on ? "ring-2" : "opacity-55 hover:opacity-100",
                    )}
                  >
                    {on && <Check size={13} aria-hidden />}
                    {label.name}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-[13px] font-semibold">
              Срок
              <input
                type="date"
                value={card.dueDate ?? ""}
                onChange={(e) => updateCard(card.id, { dueDate: e.target.value || null })}
                className="rounded-md border border-ink/15 bg-wall px-2 py-1.5 text-[14px] font-normal"
              />
            </label>
            {card.dueDate && (
              <button
                type="button"
                onClick={() => updateCard(card.id, { dueDate: null })}
                className="rounded-md px-2 py-1.5 text-[13px] text-cobalt hover:bg-cobalt/10"
              >
                Убрать срок
              </button>
            )}
          </div>

          <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
            Описание
            <textarea
              defaultValue={card.description}
              rows={4}
              maxLength={5000}
              placeholder="Контекст, ссылки, критерии готовности"
              onBlur={(e) => {
                const description = e.currentTarget.value;
                if (description !== card.description) updateCard(card.id, { description });
              }}
              className="resize-y rounded-md border border-ink/15 bg-wall px-3 py-2 text-[14px] leading-relaxed font-normal placeholder:text-ink-faint"
            />
          </label>

          <section aria-labelledby="checklist-title">
            <div className="mb-2 flex items-baseline justify-between">
              <h3 id="checklist-title" className="text-[13px] font-semibold">
                Чек-лист
              </h3>
              {total > 0 && (
                <span className="text-[12px] text-ink-soft tabular-nums">
                  {done} из {total}
                </span>
              )}
            </div>
            {total > 0 && (
              <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-wall-deep" aria-hidden>
                <div
                  className={clsx("h-full rounded-full transition-[width]", done === total ? "bg-ok" : "bg-cobalt")}
                  style={{ width: `${(done / total) * 100}%` }}
                />
              </div>
            )}
            <ul className="flex flex-col gap-1">
              {card.checklist.map((item) => (
                <li key={item.id} className="group flex items-center gap-2 rounded px-1 py-0.5 hover:bg-wall">
                  <input
                    id={`chk-${item.id}`}
                    type="checkbox"
                    checked={item.done}
                    onChange={() => toggleChecklistItem(card.id, item.id)}
                    className="size-4 accent-cobalt"
                  />
                  <label
                    htmlFor={`chk-${item.id}`}
                    className={clsx("flex-1 text-[14px]", item.done && "text-ink-faint line-through")}
                  >
                    {item.text}
                  </label>
                  <button
                    type="button"
                    aria-label={`Удалить пункт «${item.text}»`}
                    onClick={() => removeChecklistItem(card.id, item.id)}
                    className="rounded p-1 text-ink-faint opacity-0 group-hover:opacity-100 hover:text-alarm focus:opacity-100 [@media(hover:none)]:opacity-100"
                  >
                    <X size={14} aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
            <form
              className="mt-2 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                addItem();
              }}
            >
              <input
                value={newItem}
                maxLength={200}
                onChange={(e) => setNewItem(e.target.value)}
                placeholder="Новый пункт"
                aria-label="Новый пункт чек-листа"
                className="min-w-0 flex-1 rounded-md border border-ink/15 bg-wall px-3 py-1.5 text-[14px] placeholder:text-ink-faint"
              />
              <button type="submit" className="rounded-md bg-ink/8 px-3 py-1.5 text-[13px] font-medium hover:bg-ink/12">
                Добавить пункт
              </button>
            </form>
          </section>
        </fieldset>

        {board.source === "remote" && <CardDiscussion cardId={card.id} board={board} readOnly={readOnly} />}

        <div className="flex justify-between border-t border-ink/10 pt-4">
          {readOnly ? (
            <span />
          ) : (
            <button
              type="button"
              onClick={() => {
                if (window.confirm(`Удалить карточку «${card.title}»?`)) {
                  deleteCard(card.id);
                  onClose();
                }
              }}
              className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-[13px] text-alarm hover:bg-alarm-soft"
            >
              <Trash2 size={14} aria-hidden /> Удалить карточку
            </button>
          )}
          <button
            type="button"
            onClick={() => ref.current?.close()}
            className="rounded-md bg-cobalt px-4 py-1.5 text-[14px] font-medium text-on-cobalt hover:bg-cobalt-deep"
          >
            Готово
          </button>
        </div>
      </div>
    </dialog>
  );
}
