import { describe, expect, it } from "vitest";
import {
  arrayMove,
  checklistProgress,
  dueState,
  formatRelative,
  matchesFilter,
  moveCard,
  POSITION_STEP,
  positionBetween,
  wipStatus,
} from "../board-logic";
import type { BoardsState, Card } from "../types";

function card(id: string, columnId: string, extra: Partial<Card> = {}): Card {
  return {
    id,
    columnId,
    title: id,
    description: "",
    labelIds: [],
    dueDate: null,
    checklist: [],
    position: 0,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    ...extra,
  };
}

/** Доска: колонка a — [1, 2, 3], колонка b — [4]. */
function state(): BoardsState {
  const column = (id: string, cardIds: string[]) => ({
    id,
    boardId: "board",
    title: id,
    wipLimit: null,
    position: 0,
    cardIds,
  });
  return {
    boardOrder: ["board"],
    boards: {},
    columns: { a: column("a", ["1", "2", "3"]), b: column("b", ["4"]) },
    cards: { 1: card("1", "a"), 2: card("2", "a"), 3: card("3", "a"), 4: card("4", "b") },
  };
}

describe("arrayMove", () => {
  it("переставляет элемент и не меняет исходный массив", () => {
    const list = ["a", "b", "c", "d"];
    expect(arrayMove(list, 0, 2)).toEqual(["b", "c", "a", "d"]);
    expect(arrayMove(list, 3, 0)).toEqual(["d", "a", "b", "c"]);
    expect(list).toEqual(["a", "b", "c", "d"]);
  });

  it("зажимает индекс в границы списка", () => {
    expect(arrayMove(["a", "b", "c"], 0, 99)).toEqual(["b", "c", "a"]);
  });
});

describe("moveCard", () => {
  it("меняет порядок внутри колонки", () => {
    const next = moveCard(state(), "1", "a", 2);
    expect(next.columns.a.cardIds).toEqual(["2", "3", "1"]);
    expect(next.cards["1"].columnId).toBe("a");
  });

  it("переносит карточку в другую колонку на нужное место", () => {
    const next = moveCard(state(), "2", "b", 0);
    expect(next.columns.a.cardIds).toEqual(["1", "3"]);
    expect(next.columns.b.cardIds).toEqual(["2", "4"]);
    expect(next.cards["2"].columnId).toBe("b");
  });

  it("возвращает то же состояние, если переносить нечего", () => {
    const s = state();
    expect(moveCard(s, "1", "a", 0)).toBe(s);
    expect(moveCard(s, "нет", "a", 0)).toBe(s);
    expect(moveCard(s, "1", "нет", 0)).toBe(s);
  });
});

describe("wipStatus", () => {
  it.each([
    [2, null, "none"],
    [2, 0, "none"],
    [1, 3, "ok"],
    [3, 3, "full"],
    [4, 3, "over"],
  ] as const)("%i карточек при лимите %s → %s", (count, limit, expected) => {
    expect(wipStatus(count, limit)).toBe(expected);
  });
});

describe("dueState", () => {
  const now = new Date(2026, 11, 5, 15, 0);

  it.each([
    [null, "none"],
    ["2026-12-04", "overdue"],
    ["2026-12-05", "today"],
    ["2026-12-07", "soon"],
    ["2026-12-08", "later"],
  ] as const)("срок %s → %s", (date, expected) => {
    expect(dueState(date, now)).toBe(expected);
  });
});

describe("checklistProgress", () => {
  it("считает выполненные пункты", () => {
    const checklist = [
      { id: "x", text: "x", done: true, position: 1 },
      { id: "y", text: "y", done: false, position: 2 },
    ];
    expect(checklistProgress({ checklist })).toEqual({ done: 1, total: 2 });
  });
});

describe("matchesFilter", () => {
  const c = card("1", "a", { title: "Починить оплату", description: "Stripe webhook", labelIds: ["bug"] });

  it("ищет по названию и описанию без учёта регистра", () => {
    expect(matchesFilter(c, { query: "ОПЛАТ", labelIds: [] })).toBe(true);
    expect(matchesFilter(c, { query: "webhook", labelIds: [] })).toBe(true);
    expect(matchesFilter(c, { query: "дизайн", labelIds: [] })).toBe(false);
  });

  it("показывает карточку, если есть хотя бы одна из выбранных меток", () => {
    expect(matchesFilter(c, { query: "", labelIds: ["design", "bug"] })).toBe(true);
    expect(matchesFilter(c, { query: "", labelIds: ["design"] })).toBe(false);
  });
});

describe("positionBetween", () => {
  it("ставит первую карточку на шаг, а крайние — на шаг от соседа", () => {
    expect(positionBetween(undefined, undefined)).toBe(POSITION_STEP);
    expect(positionBetween(undefined, 1024)).toBe(0);
    expect(positionBetween(1024, undefined)).toBe(2048);
  });

  it("ставит карточку ровно между соседями", () => {
    const p = positionBetween(1024, 2048);
    expect(p).toBe(1536);
    expect(p).toBeGreaterThan(1024);
    expect(p).toBeLessThan(2048);
  });
});

describe("formatRelative", () => {
  const now = new Date("2026-12-05T12:00:00+03:00").getTime();
  const ago = (ms: number) => new Date(now - ms).toISOString();

  it("пишет время по-человечески", () => {
    expect(formatRelative(ago(10_000), now)).toBe("только что");
    expect(formatRelative(ago(5 * 60_000), now)).toBe("5 минут назад");
    expect(formatRelative(ago(3 * 3_600_000), now)).toBe("3 часа назад");
    expect(formatRelative(ago(24 * 3_600_000), now)).toBe("вчера");
  });

  it("для старых событий показывает дату, год — только если он другой", () => {
    expect(formatRelative("2026-11-20T09:00:00+03:00", now)).toBe("20 ноября");
    expect(formatRelative("2025-11-20T09:00:00+03:00", now)).toBe("20 ноября 2025 г.");
  });
});
