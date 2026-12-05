/**
 * Чистые функции над состоянием досок. Никаких сайд-эффектов —
 * их легко тестировать и переиспользовать при переходе на Supabase.
 */
import type { BoardsState, Card, WipStatus } from "./types";

export function clampIndex(index: number, length: number) {
  return Math.max(0, Math.min(index, length));
}

export function arrayMove<T>(list: T[], from: number, to: number): T[] {
  const next = list.slice();
  const [item] = next.splice(from, 1);
  next.splice(clampIndex(to, next.length), 0, item);
  return next;
}

/** Переносит карточку в колонку toColumnId на позицию toIndex. */
export function moveCard(
  state: BoardsState,
  cardId: string,
  toColumnId: string,
  toIndex: number,
): BoardsState {
  const card = state.cards[cardId];
  const target = state.columns[toColumnId];
  if (!card || !target) return state;

  const source = state.columns[card.columnId];
  if (!source) return state;

  if (source.id === target.id) {
    const from = source.cardIds.indexOf(cardId);
    const to = clampIndex(toIndex, source.cardIds.length - 1);
    if (from === to) return state;
    return {
      ...state,
      columns: {
        ...state.columns,
        [source.id]: { ...source, cardIds: arrayMove(source.cardIds, from, to) },
      },
    };
  }

  const sourceIds = source.cardIds.filter((id) => id !== cardId);
  const targetIds = target.cardIds.filter((id) => id !== cardId);
  targetIds.splice(clampIndex(toIndex, targetIds.length), 0, cardId);

  return {
    ...state,
    columns: {
      ...state.columns,
      [source.id]: { ...source, cardIds: sourceIds },
      [target.id]: { ...target, cardIds: targetIds },
    },
    cards: {
      ...state.cards,
      [cardId]: { ...card, columnId: target.id, updatedAt: new Date().toISOString() },
    },
  };
}

export function wipStatus(count: number, limit: number | null): WipStatus {
  if (limit == null || limit <= 0) return "none";
  if (count > limit) return "over";
  if (count === limit) return "full";
  return "ok";
}

export type DueState = "none" | "overdue" | "today" | "soon" | "later";

/** Состояние срока относительно сегодняшнего дня (по локальному времени). */
export function dueState(dueDate: string | null, now?: Date): DueState {
  if (!dueDate) return "none";
  now ??= new Date();
  const [y, m, d] = dueDate.split("-").map(Number);
  const due = new Date(y, m - 1, d);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((due.getTime() - today.getTime()) / 86_400_000);
  if (days < 0) return "overdue";
  if (days === 0) return "today";
  if (days <= 2) return "soon";
  return "later";
}

export function checklistProgress(card: Pick<Card, "checklist">) {
  const total = card.checklist.length;
  const done = card.checklist.filter((i) => i.done).length;
  return { done, total };
}

export interface CardFilter {
  query: string;
  labelIds: string[];
}

export function matchesFilter(card: Card, filter: CardFilter): boolean {
  const q = filter.query.trim().toLowerCase();
  if (q && !`${card.title} ${card.description}`.toLowerCase().includes(q)) return false;
  if (filter.labelIds.length && !filter.labelIds.some((id) => card.labelIds.includes(id))) {
    return false;
  }
  return true;
}

const dateFormatter = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short" });

export function formatDue(dueDate: string) {
  const [y, m, d] = dueDate.split("-").map(Number);
  return dateFormatter.format(new Date(y, m - 1, d)).replace(".", "");
}

export const POSITION_STEP = 1024;

/** Позиция между соседями для дробного порядка (как в колонке position в БД). */
export function positionBetween(prev: number | undefined, next: number | undefined): number {
  if (prev == null && next == null) return POSITION_STEP;
  if (prev == null) return next! - POSITION_STEP;
  if (next == null) return prev + POSITION_STEP;
  return (prev + next) / 2;
}

const relativeFormatter = new Intl.RelativeTimeFormat("ru", { numeric: "auto" });
const shortDate = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long" });
const fullDate = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric" });
export const exactTime = new Intl.DateTimeFormat("ru-RU", { dateStyle: "long", timeStyle: "short" });

/** «только что», «5 минут назад», «вчера», «3 декабря». */
export function formatRelative(iso: string, now: number): string {
  const then = new Date(iso);
  const seconds = Math.round((now - then.getTime()) / 1000);
  if (seconds < 45) return "только что";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return relativeFormatter.format(-minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (hours < 24) return relativeFormatter.format(-hours, "hour");
  const days = Math.round(hours / 24);
  if (days < 7) return relativeFormatter.format(-days, "day");
  return (then.getFullYear() === new Date(now).getFullYear() ? shortDate : fullDate).format(then);
}
