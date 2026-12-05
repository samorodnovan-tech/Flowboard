"use client";

/**
 * Состояние досок (Zustand).
 *
 * Две доски-«источника»:
 *  - local  — демо-доска, сохраняется в localStorage;
 *  - remote — доски из Supabase.
 *
 * Для remote действия — оптимистичные: сначала меняем состояние здесь, затем
 * отправляем запрос. Запросы идут строго по очереди, чтобы порядок изменений
 * в БД совпадал с порядком на экране. При ошибке доска перезагружается с сервера.
 */
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { arrayMove, moveCard, positionBetween } from "./board-logic";
import { fetchBoard, fetchBoards, remote } from "./remote";
import { buildDemoState, createBoardEntities, newId } from "./seed";
import type { Board, BoardsState, Card, Column } from "./types";

type CardPatch = Partial<Pick<Card, "title" | "description" | "dueDate">>;
type ColumnPatch = Partial<Pick<Column, "title" | "wipLimit">>;
type BoardPatch = Partial<Pick<Board, "title" | "description">>;

export type LoadStatus = "idle" | "loading" | "ready" | "missing" | "error";

interface BoardsActions {
  /** Загрузить список досок пользователя из Supabase. */
  loadBoards: () => Promise<void>;
  /** Загрузить одну доску из Supabase. */
  loadBoard: (boardId: string) => Promise<void>;

  createBoard: (title: string, description?: string) => Promise<string>;
  updateBoard: (boardId: string, patch: BoardPatch) => void;
  deleteBoard: (boardId: string) => void;

  addColumn: (boardId: string, title: string) => void;
  updateColumn: (columnId: string, patch: ColumnPatch) => void;
  deleteColumn: (columnId: string) => void;
  moveColumn: (boardId: string, from: number, to: number) => void;

  addCard: (columnId: string, title: string) => string;
  updateCard: (cardId: string, patch: CardPatch) => void;
  deleteCard: (cardId: string) => void;
  /** Переставить карточку локально (во время перетаскивания). */
  moveCard: (cardId: string, toColumnId: string, toIndex: number) => void;
  /** Зафиксировать текущее место карточки: пересчитать position и сохранить. */
  commitCardPosition: (cardId: string) => void;

  toggleCardLabel: (cardId: string, labelId: string) => void;
  addChecklistItem: (cardId: string, text: string) => void;
  toggleChecklistItem: (cardId: string, itemId: string) => void;
  removeChecklistItem: (cardId: string, itemId: string) => void;

  resetDemo: () => void;
  dismissSyncError: () => void;
  bumpMembers: () => void;
}

interface MetaState {
  listStatus: LoadStatus;
  boardStatus: Record<string, LoadStatus>;
  syncError: string | null;
  /** Сколько запросов ещё не дошло до сервера. Пока > 0, обновления из realtime ждут. */
  pendingSync: number;
  /** Растёт при изменении состава участников — сигнал перечитать список. */
  membersVersion: number;
}

export type BoardsStore = BoardsState & MetaState & BoardsActions;

const now = () => new Date().toISOString();

/** Слить загруженное состояние: заменить сущности перечисленных досок, остальные не трогать. */
function mergeBoards(state: BoardsState, loaded: BoardsState, replaceAllRemote: boolean): BoardsState {
  const boards = { ...state.boards };
  const columns = { ...state.columns };
  const cards = { ...state.cards };

  const drop = (boardId: string) => {
    const board = boards[boardId];
    if (!board) return;
    for (const columnId of board.columnIds) {
      for (const cardId of columns[columnId]?.cardIds ?? []) delete cards[cardId];
      delete columns[columnId];
    }
    delete boards[boardId];
  };

  if (replaceAllRemote) {
    for (const id of Object.keys(boards)) if (boards[id].source === "remote") drop(id);
  } else {
    for (const id of loaded.boardOrder) drop(id);
  }

  Object.assign(boards, loaded.boards);
  Object.assign(columns, loaded.columns);
  Object.assign(cards, loaded.cards);

  const local = state.boardOrder.filter((id) => boards[id]?.source === "local");
  const remoteOrder = replaceAllRemote
    ? loaded.boardOrder
    : [...loaded.boardOrder, ...state.boardOrder.filter((id) => boards[id]?.source === "remote" && !loaded.boards[id])];

  return { boards, columns, cards, boardOrder: [...remoteOrder, ...local] };
}

export const useBoards = create<BoardsStore>()(
  persist(
    (set, get) => {
      // ───── синхронизация с Supabase ─────
      let queue: Promise<unknown> = Promise.resolve();

      const isRemote = (boardId: string | undefined) => !!boardId && get().boards[boardId]?.source === "remote";

      /** Поставить запрос в очередь. При ошибке — сообщение и перезагрузка доски с сервера. */
      const sync = (boardId: string, op: () => Promise<void>) => {
        if (!isRemote(boardId)) return;
        set((s) => ({ pendingSync: s.pendingSync + 1 }));
        queue = queue
          .then(op)
          .catch(async (error: Error) => {
            console.error("[flowboard] sync failed", error);
            set({
              syncError: navigator.onLine
                ? "Не удалось сохранить изменение. Показываем актуальную версию доски."
                : "Нет подключения к интернету: изменение не сохранилось. Доска обновится, когда связь вернётся.",
            });
            await get().loadBoard(boardId);
          })
          .finally(() => set((s) => ({ pendingSync: s.pendingSync - 1 })));
      };

      const boardOfColumn = (columnId: string) => get().columns[columnId]?.boardId;
      const boardOfCard = (cardId: string) => {
        const card = get().cards[cardId];
        return card ? boardOfColumn(card.columnId) : undefined;
      };

      const patchCard = (cardId: string, patch: Partial<Card>) =>
        set((s) => {
          const card = s.cards[cardId];
          if (!card) return s;
          return { cards: { ...s.cards, [cardId]: { ...card, ...patch, updatedAt: now() } } };
        });

      return {
        ...buildDemoState(),
        listStatus: "idle",
        boardStatus: {},
        syncError: null,
        pendingSync: 0,
        membersVersion: 0,

        async loadBoards() {
          set({ listStatus: "loading" });
          try {
            const loaded = await fetchBoards();
            set((s) => ({ ...mergeBoards(s, loaded, true), listStatus: "ready" }));
          } catch (error) {
            console.error("[flowboard] loadBoards", error);
            set({ listStatus: "error" });
          }
        },

        async loadBoard(boardId) {
          set((s) => ({ boardStatus: { ...s.boardStatus, [boardId]: s.boards[boardId] ? "ready" : "loading" } }));
          try {
            const loaded = await fetchBoard(boardId);
            if (!loaded) {
              set((s) => ({ boardStatus: { ...s.boardStatus, [boardId]: "missing" } }));
              return;
            }
            set((s) => ({ ...mergeBoards(s, loaded, false), boardStatus: { ...s.boardStatus, [boardId]: "ready" } }));
          } catch (error) {
            console.error("[flowboard] loadBoard", error);
            // Доска уже на экране — не прячем её за ошибкой, а сообщаем, что данные могли устареть.
            set((s) =>
              s.boards[boardId]
                ? { syncError: s.syncError ?? "Не удалось обновить доску. Изменения коллег могут быть не видны." }
                : { boardStatus: { ...s.boardStatus, [boardId]: "error" } },
            );
          }
        },

        async createBoard(title, description = "") {
          const { board, columns } = createBoardEntities(title.trim(), description.trim(), "remote");
          await remote.createBoard(board, columns);
          set((s) => ({
            boardOrder: [board.id, ...s.boardOrder],
            boards: { ...s.boards, [board.id]: board },
            columns: { ...s.columns, ...Object.fromEntries(columns.map((c) => [c.id, c])) },
            boardStatus: { ...s.boardStatus, [board.id]: "ready" },
          }));
          return board.id;
        },

        updateBoard(boardId, patch) {
          set((s) => {
            const board = s.boards[boardId];
            if (!board) return s;
            return { boards: { ...s.boards, [boardId]: { ...board, ...patch, updatedAt: now() } } };
          });
          sync(boardId, () => remote.updateBoard(boardId, patch));
        },

        deleteBoard(boardId) {
          sync(boardId, () => remote.deleteBoard(boardId));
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
            return { boards, columns, cards, boardOrder: s.boardOrder.filter((id) => id !== boardId) };
          });
        },

        addColumn(boardId, title) {
          const s = get();
          const board = s.boards[boardId];
          if (!board) return;
          const last = s.columns[board.columnIds.at(-1) ?? ""];
          const column: Column = {
            id: newId(),
            boardId,
            title: title.trim(),
            wipLimit: null,
            position: positionBetween(last?.position, undefined),
            cardIds: [],
          };
          set({
            columns: { ...s.columns, [column.id]: column },
            boards: { ...s.boards, [boardId]: { ...board, columnIds: [...board.columnIds, column.id], updatedAt: now() } },
          });
          sync(boardId, () => remote.insertColumn(column));
        },

        updateColumn(columnId, patch) {
          const column = get().columns[columnId];
          if (!column) return;
          set((s) => ({ columns: { ...s.columns, [columnId]: { ...column, ...patch } } }));
          sync(column.boardId, () =>
            remote.updateColumn(columnId, {
              ...(patch.title !== undefined && { title: patch.title }),
              ...(patch.wipLimit !== undefined && { wip_limit: patch.wipLimit }),
            }),
          );
        },

        deleteColumn(columnId) {
          const column = get().columns[columnId];
          if (!column) return;
          sync(column.boardId, () => remote.deleteColumn(columnId));
          set((s) => {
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
          const s = get();
          const board = s.boards[boardId];
          if (!board || from === to) return;
          const columnIds = arrayMove(board.columnIds, from, to);
          const id = columnIds[to];
          const position = positionBetween(
            s.columns[columnIds[to - 1]]?.position,
            s.columns[columnIds[to + 1]]?.position,
          );
          set({
            boards: { ...s.boards, [boardId]: { ...board, columnIds, updatedAt: now() } },
            columns: { ...s.columns, [id]: { ...s.columns[id], position } },
          });
          sync(boardId, () => remote.updateColumn(id, { position }));
        },

        addCard(columnId, title) {
          const s = get();
          const column = s.columns[columnId];
          if (!column) return "";
          const last = s.cards[column.cardIds.at(-1) ?? ""];
          const card: Card = {
            id: newId(),
            columnId,
            title: title.trim(),
            description: "",
            labelIds: [],
            dueDate: null,
            checklist: [],
            position: positionBetween(last?.position, undefined),
            createdAt: now(),
            updatedAt: now(),
          };
          set({
            cards: { ...s.cards, [card.id]: card },
            columns: { ...s.columns, [columnId]: { ...column, cardIds: [...column.cardIds, card.id] } },
          });
          sync(column.boardId, () => remote.insertCard(column.boardId, card));
          return card.id;
        },

        updateCard(cardId, patch) {
          patchCard(cardId, patch);
          sync(boardOfCard(cardId)!, () =>
            remote.updateCard(cardId, {
              ...(patch.title !== undefined && { title: patch.title }),
              ...(patch.description !== undefined && { description: patch.description }),
              ...(patch.dueDate !== undefined && { due_date: patch.dueDate }),
            }),
          );
        },

        deleteCard(cardId) {
          const s = get();
          const card = s.cards[cardId];
          if (!card) return;
          const column = s.columns[card.columnId];
          sync(column.boardId, () => remote.deleteCard(cardId));
          const cards = { ...s.cards };
          delete cards[cardId];
          set({
            cards,
            columns: { ...s.columns, [column.id]: { ...column, cardIds: column.cardIds.filter((id) => id !== cardId) } },
          });
        },

        moveCard(cardId, toColumnId, toIndex) {
          const s = get();
          const next = moveCard(s, cardId, toColumnId, toIndex);
          if (next !== s) set({ columns: next.columns, cards: next.cards });
        },

        commitCardPosition(cardId) {
          const s = get();
          const card = s.cards[cardId];
          if (!card) return;
          const ids = s.columns[card.columnId].cardIds;
          const index = ids.indexOf(cardId);
          const prev = s.cards[ids[index - 1]]?.position;
          const next = s.cards[ids[index + 1]]?.position;
          // Позиция уже между соседями — ничего не меняем.
          const fits = (prev == null || card.position > prev) && (next == null || card.position < next);
          const position = fits ? card.position : positionBetween(prev, next);
          patchCard(cardId, { position });
          sync(boardOfCard(cardId)!, () => remote.updateCard(cardId, { column_id: card.columnId, position }));
        },

        toggleCardLabel(cardId, labelId) {
          const card = get().cards[cardId];
          if (!card) return;
          const on = !card.labelIds.includes(labelId);
          patchCard(cardId, { labelIds: on ? [...card.labelIds, labelId] : card.labelIds.filter((l) => l !== labelId) });
          sync(boardOfCard(cardId)!, () => remote.setCardLabel(cardId, labelId, on));
        },

        addChecklistItem(cardId, text) {
          const card = get().cards[cardId];
          if (!card || !text.trim()) return;
          const item = {
            id: newId(),
            text: text.trim(),
            done: false,
            position: positionBetween(card.checklist.at(-1)?.position, undefined),
          };
          patchCard(cardId, { checklist: [...card.checklist, item] });
          sync(boardOfCard(cardId)!, () => remote.insertChecklistItem(cardId, item));
        },

        toggleChecklistItem(cardId, itemId) {
          const card = get().cards[cardId];
          const item = card?.checklist.find((i) => i.id === itemId);
          if (!card || !item) return;
          patchCard(cardId, {
            checklist: card.checklist.map((i) => (i.id === itemId ? { ...i, done: !i.done } : i)),
          });
          sync(boardOfCard(cardId)!, () => remote.updateChecklistItem(itemId, { done: !item.done }));
        },

        removeChecklistItem(cardId, itemId) {
          const card = get().cards[cardId];
          if (!card) return;
          patchCard(cardId, { checklist: card.checklist.filter((i) => i.id !== itemId) });
          sync(boardOfCard(cardId)!, () => remote.deleteChecklistItem(itemId));
        },

        resetDemo() {
          set((s) => mergeBoards(s, buildDemoState(), false));
        },

        dismissSyncError() {
          set({ syncError: null });
        },

        bumpMembers() {
          set((s) => ({ membersVersion: s.membersVersion + 1 }));
        },
      };
    },
    {
      name: "flowboard:v2",
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      // В браузере храним только демо-доску; доски из Supabase всегда грузим заново.
      partialize: (s) => {
        const boardOrder = s.boardOrder.filter((id) => s.boards[id]?.source === "local");
        const boards = Object.fromEntries(boardOrder.map((id) => [id, s.boards[id]]));
        const columnIds = boardOrder.flatMap((id) => s.boards[id].columnIds);
        const columns = Object.fromEntries(columnIds.map((id) => [id, s.columns[id]]));
        const cardIds = columnIds.flatMap((id) => s.columns[id]?.cardIds ?? []);
        const cards = Object.fromEntries(cardIds.map((id) => [id, s.cards[id]]));
        return { boardOrder, boards, columns, cards };
      },
      // Восстановление не должно затирать уже загруженные доски из Supabase.
      merge: (persisted, current) =>
        persisted ? { ...current, ...mergeBoards(current, persisted as BoardsState, false) } : current,
    },
  ),
);
