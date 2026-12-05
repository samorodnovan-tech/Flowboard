export type LabelColor = "cobalt" | "signal" | "alarm" | "ok" | "violet" | "slate";

export interface Label {
  id: string;
  name: string;
  color: LabelColor;
}

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
  position: number;
}

export interface Card {
  id: string;
  columnId: string;
  title: string;
  description: string;
  labelIds: string[];
  /** ISO-дата без времени: "2026-12-24" */
  dueDate: string | null;
  checklist: ChecklistItem[];
  /** Дробный порядок внутри колонки (как в БД). Порядок на экране задаёт Column.cardIds. */
  position: number;
  /** Число комментариев (только у досок в Supabase). */
  commentCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface Column {
  id: string;
  boardId: string;
  title: string;
  /** Лимит незавершённой работы (WIP). null — без лимита. */
  wipLimit: number | null;
  position: number;
  cardIds: string[];
}

export type BoardRole = "owner" | "editor" | "viewer";

export interface Board {
  id: string;
  /** local — демо в браузере, remote — хранится в Supabase. */
  source: "local" | "remote";
  role: BoardRole;
  title: string;
  description: string;
  columnIds: string[];
  labels: Label[];
  createdAt: string;
  updatedAt: string;
}

export interface BoardsState {
  boardOrder: string[];
  boards: Record<string, Board>;
  columns: Record<string, Column>;
  cards: Record<string, Card>;
}

export type WipStatus = "none" | "ok" | "full" | "over";
