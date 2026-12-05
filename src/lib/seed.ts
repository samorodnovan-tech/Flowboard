import { POSITION_STEP } from "./board-logic";
import type { Board, BoardsState, Card, Column, Label } from "./types";

export const newId = () => crypto.randomUUID();

export const DEFAULT_LABELS: Omit<Label, "id">[] = [
  { name: "Фронтенд", color: "cobalt" },
  { name: "Бэкенд", color: "violet" },
  { name: "Баг", color: "alarm" },
  { name: "Дизайн", color: "signal" },
  { name: "Инфраструктура", color: "slate" },
  { name: "Быстрая победа", color: "ok" },
];

export const DEFAULT_COLUMNS: { title: string; wipLimit: number | null }[] = [
  { title: "Очередь", wipLimit: null },
  { title: "В работе", wipLimit: 3 },
  { title: "На проверке", wipLimit: 2 },
  { title: "Готово", wipLimit: null },
];

function isoDay(offsetDays: number, now: Date) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offsetDays);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/** Пустая доска со стандартными колонками и метками. */
export function createBoardEntities(title: string, description = "", source: Board["source"] = "remote") {
  const now = new Date().toISOString();
  const boardId = newId();
  const labels = DEFAULT_LABELS.map((l) => ({ ...l, id: newId() }));
  const columns: Column[] = DEFAULT_COLUMNS.map((c, i) => ({
    id: newId(),
    boardId,
    title: c.title,
    wipLimit: c.wipLimit,
    position: (i + 1) * POSITION_STEP,
    cardIds: [],
  }));
  const board: Board = {
    id: boardId,
    source,
    role: "owner",
    title,
    description,
    columnIds: columns.map((c) => c.id),
    labels,
    createdAt: now,
    updatedAt: now,
  };
  return { board, columns };
}

type SeedCard = {
  title: string;
  description?: string;
  labels?: string[];
  due?: number;
  checklist?: [string, boolean][];
};

const DEMO: Record<string, SeedCard[]> = {
  Очередь: [
    {
      title: "Экран онбординга: три шага вместо пяти",
      description: "По итогам интервью пользователи бросают онбординг на 4-м шаге.",
      labels: ["Дизайн", "Фронтенд"],
      due: 6,
    },
    { title: "Push-уведомления о смене статуса заказа", labels: ["Бэкенд"], due: 10 },
    { title: "Тёмная тема для настроек профиля", labels: ["Фронтенд", "Быстрая победа"] },
  ],
  "В работе": [
    {
      title: "Оплата через СБП",
      description: "Интеграция с платёжным шлюзом, обработка webhook об успешной оплате.",
      labels: ["Бэкенд"],
      due: 1,
      checklist: [
        ["Договор с эквайером", true],
        ["Создание платежа", true],
        ["Обработка webhook", false],
        ["Возвраты", false],
      ],
    },
    {
      title: "Корзина теряет товары после перезапуска",
      description: "Воспроизводится на Android 14 при выгрузке приложения из памяти.",
      labels: ["Баг", "Фронтенд"],
      due: -1,
    },
    {
      title: "CI: прогон e2e-тестов на каждый PR",
      labels: ["Инфраструктура"],
      checklist: [
        ["Playwright в GitHub Actions", true],
        ["Кэш зависимостей", false],
      ],
    },
  ],
  "На проверке": [
    {
      title: "Поиск по каталогу с подсказками",
      labels: ["Фронтенд", "Бэкенд"],
      due: 0,
      checklist: [
        ["Debounce запросов", true],
        ["Подсветка совпадений", true],
      ],
    },
  ],
  Готово: [
    { title: "Авторизация по номеру телефона", labels: ["Бэкенд"] },
    { title: "Иконки приложения для App Store и RuStore", labels: ["Дизайн"] },
  ],
};

export function buildDemoState(now = new Date()): BoardsState {
  const { board, columns } = createBoardEntities(
    "Запуск мобильного приложения",
    "Релиз 1.0 магазина. Лимиты WIP держат команду в фокусе.",
    "local",
  );
  board.id = "demo";
  columns.forEach((c) => (c.boardId = "demo"));

  const labelByName = Object.fromEntries(board.labels.map((l) => [l.name, l.id]));
  const cards: Record<string, Card> = {};
  const iso = now.toISOString();

  for (const column of columns) {
    for (const [index, seed] of (DEMO[column.title] ?? []).entries()) {
      const id = newId();
      cards[id] = {
        id,
        columnId: column.id,
        title: seed.title,
        description: seed.description ?? "",
        labelIds: (seed.labels ?? []).map((n) => labelByName[n]).filter(Boolean),
        dueDate: seed.due == null ? null : isoDay(seed.due, now),
        checklist: (seed.checklist ?? []).map(([text, done], i) => ({
          id: newId(),
          text,
          done,
          position: (i + 1) * POSITION_STEP,
        })),
        position: (index + 1) * POSITION_STEP,
        createdAt: iso,
        updatedAt: iso,
      };
      column.cardIds.push(id);
    }
  }

  return {
    boardOrder: [board.id],
    boards: { [board.id]: board },
    columns: Object.fromEntries(columns.map((c) => [c.id, c])),
    cards,
  };
}
