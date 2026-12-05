"use client";

/**
 * Локальное хранилище досок (Zustand + localStorage).
 * На этапе 2 действия станут оптимистичными обновлениями поверх Supabase:
 * сначала меняем состояние здесь, затем отправляем запрос и откатываем при ошибке.
 */
import { nanoid } from "nanoid";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { arrayMove, moveCard } from "./board-logic";
import { buildDemoState, createBoardEntities } from "./seed";
import type { Board, BoardsState, Card, Column } from "./types";

type CardPatch = Partial<Pick<Card, "title" | "description" | "labelIds" | "dueDate" | "checklist">>;
type ColumnPatch = Partial<Pick<Column, "title" | "wipLimit">>;
type BoardPatch = Partial<Pick<Board, "title" | "description">>;

interface BoardsActions {
  createBoard: (title: string, description?: string) => string;
  updateBoard: (boardId: string, patch: BoardPatch) => void;
  deleteBoard: (boardId: string) => void;

  addColumn: (boardId: string, title: string) => void;
  updateColumn: (columnId: string, patch: ColumnPatch) => void;
  deleteColumn: (columnId: string) => void;
  moveColumn: (boardId: string, from: number, to: number) => void;

  addCard: (columnId: string, title: string) => string;
  updateCard: (cardId: string, patch: CardPatch) => void;
  deleteCard: (cardId: string) => void;
  moveCard: (cardId: string, toColumnId: string, toIndex: number) => void;

  resetDemo: () => void;
}

export type BoardsStore = BoardsState & BoardsActions;

const now = () => new Date().toISOString();

function touchBoard(state: BoardsState, boardId: string) {
  const board = state.boards[boardId];
  return board ? { ...state.boards, [boardId]: { ...board, updatedAt: now() } } : state.boards;
}

export const useBoards = create<BoardsStore>()(
  persist(
    (set, get) => ({
      ...buildDemoState(),

      createBoard(title, description = "") {
        const { board, columns } = createBoardEntities(title.trim(), description.trim());
        set((s) => ({
          boardOrder: [board.id, ...s.boardOrder],
          boards: { ...s.boards, [board.id]: board },
          columns: { ...s.columns, ...Object.fromEntries(columns.map((c) => [c.id, c])) },
        }));
        return board.id;
      },

      updateBoard(boardId, patch) {
        set((s) => {
          const board = s.boards[boardId];
          if (!board) return s;
          return { boards: { ...s.boards, [boardId]: { ...board, ...patch, updatedAt: now() } } };
        });
      },

      deleteBoard(boardId) {
        set((s) => {
          const board = s.boards[boardId];
          if (!board) return s;
          const columns = { ...s.columns };
          const cards = { ...s.cards };
          for (const columnId of board.columnIds) {
            for (const cardId of columns[columnId]?.cardIds ?? []) delete cards[cardId];
            delete columns[columnId];
          }
          const boards = { ...s.boards };
          delete boards[boardId];
          return {
            boards,
            columns,
            cards,
            boardOrder: s.boardOrder.filter((id) => id !== boardId),
          };
        });
      },

      addColumn(boardId, title) {
        set((s) => {
          const board = s.boards[boardId];
          if (!board) return s;
          const column: Column = { id: nanoid(10), boardId, title: title.trim(), wipLimit: null, cardIds: [] };
          return {
            columns: { ...s.columns, [column.id]: column },
            boards: { ...s.boards, [boardId]: { ...board, columnIds: [...board.columnIds, column.id], updatedAt: now() } },
          };
        });
      },

      updateColumn(columnId, patch) {
        set((s) => {
          const column = s.columns[columnId];
          if (!column) return s;
          return {
            columns: { ...s.columns, [columnId]: { ...column, ...patch } },
            boards: touchBoard(s, column.boardId),
          };
        });
      },

      deleteColumn(columnId) {
        set((s) => {
          const column = s.columns[columnId];
          if (!column) return s;
          const board = s.boards[column.boardId];
          const columns = { ...s.columns };
          const cards = { ...s.cards };
          for (const cardId of column.cardIds) delete cards[cardId];
          delete columns[columnId];
          return {
            columns,
            cards,
            boards: {
              ...s.boards,
              [board.id]: { ...board, columnIds: board.columnIds.filter((id) => id !== columnId), updatedAt: now() },
            },
          };
        });
      },

      moveColumn(boardId, from, to) {
        set((s) => {
          const board = s.boards[boardId];
          if (!board || from === to) return s;
          return {
            boards: { ...s.boards, [boardId]: { ...board, columnIds: arrayMove(board.columnIds, from, to), updatedAt: now() } },
          };
        });
      },

      addCard(columnId, title) {
        const id = nanoid(10);
        set((s) => {
          const column = s.columns[columnId];
          if (!column) return s;
          const card: Card = {
            id,
            columnId,
            title: title.trim(),
            description: "",
            labelIds: [],
            dueDate: null,
            checklist: [],
            createdAt: now(),
            updatedAt: now(),
          };
          return {
            cards: { ...s.cards, [id]: card },
            columns: { ...s.columns, [columnId]: { ...column, cardIds: [...column.cardIds, id] } },
            boards: touchBoard(s, column.boardId),
          };
        });
        return id;
      },

      updateCard(cardId, patch) {
        set((s) => {
          const card = s.cards[cardId];
          if (!card) return s;
          return { cards: { ...s.cards, [cardId]: { ...card, ...patch, updatedAt: now() } } };
        });
      },

      deleteCard(cardId) {
        set((s) => {
          const card = s.cards[cardId];
          if (!card) return s;
          const column = s.columns[card.columnId];
          const cards = { ...s.cards };
          delete cards[cardId];
          return {
            cards,
            columns: { ...s.columns, [column.id]: { ...column, cardIds: column.cardIds.filter((id) => id !== cardId) } },
          };
        });
      },

      moveCard(cardId, toColumnId, toIndex) {
        const s = get();
        const next = moveCard(s, cardId, toColumnId, toIndex);
        if (next !== s) set({ columns: next.columns, cards: next.cards });
      },

      resetDemo() {
        set(buildDemoState());
      },
    }),
    {
      name: "flowboard:v1",
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      partialize: ({ boardOrder, boards, columns, cards }) => ({ boardOrder, boards, columns, cards }),
    },
  ),
);
