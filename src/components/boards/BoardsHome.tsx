"use client";

import clsx from "clsx";
import { Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { wipStatus } from "@/lib/board-logic";
import { useBoards } from "@/lib/store";
import type { Board, Column } from "@/lib/types";

const updatedFormatter = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
});

export function BoardsHome() {
  const listStatus = useBoards((s) => s.listStatus);
  const boardOrder = useBoards((s) => s.boardOrder);
  const boards = useBoards((s) => s.boards);
  const columns = useBoards((s) => s.columns);
  const { createBoard, deleteBoard, loadBoards } = useBoards.getState();
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  useEffect(() => {
    void loadBoards();
  }, [loadBoards]);

  const remoteIds = boardOrder.filter((id) => boards[id]?.source === "remote");

  async function onCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || creating) return;
    setCreating(true);
    setCreateError(null);
    try {
      const id = await createBoard(title);
      router.push(`/boards/${id}`);
    } catch (error) {
      console.error(error);
      setCreateError("Не удалось создать доску. Проверьте подключение и попробуйте ещё раз.");
      setCreating(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 overflow-y-auto px-4 py-8 sm:px-6">
      <h1 className="font-display text-[26px] font-medium">Мои доски</h1>

      <form className="mt-6 flex max-w-xl gap-2" onSubmit={onCreate}>
        <label htmlFor="new-board" className="sr-only">
          Название новой доски
        </label>
        <input
          id="new-board"
          value={title}
          maxLength={80}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Например, «Ремонт квартиры»"
          className="min-w-0 flex-1 rounded-md border border-ink/15 bg-paper px-3 py-2 text-[15px] placeholder:text-ink-faint"
        />
        <button
          type="submit"
          disabled={!title.trim() || creating}
          className="shrink-0 rounded-md bg-cobalt px-4 py-2 text-[15px] font-medium text-on-cobalt hover:bg-cobalt-deep disabled:opacity-50"
        >
          {creating ? "Создаём…" : "Создать доску"}
        </button>
      </form>
      {createError ? (
        <p role="alert" className="mt-2 text-[13px] text-alarm">
          {createError}
        </p>
      ) : (
        <p className="mt-2 text-[13px] text-ink-soft">
          В новой доске сразу будут колонки «Очередь», «В работе», «На проверке» и «Готово».
        </p>
      )}

      {listStatus === "error" ? (
        <div className="mt-8 rounded-lg bg-alarm-soft p-5">
          <p className="font-medium">Не удалось загрузить доски</p>
          <button type="button" onClick={() => void loadBoards()} className="mt-2 text-[14px] font-medium text-cobalt">
            Повторить
          </button>
        </div>
      ) : listStatus !== "ready" && remoteIds.length === 0 ? (
        <div className="mt-8 h-24 animate-pulse rounded-lg bg-wall-deep" aria-busy="true" aria-label="Загрузка досок" />
      ) : remoteIds.length === 0 ? (
        <div className="mt-10 rounded-lg border-2 border-dashed border-ink/15 p-8 text-center">
          <p className="font-medium">Досок пока нет</p>
          <p className="mt-1 text-[14px] text-ink-soft">
            Создайте первую доску выше или загляните в демо, чтобы посмотреть, как всё устроено.
          </p>
        </div>
      ) : (
        <ul className="mt-8 flex flex-col divide-y divide-ink/10 border-y border-ink/10">
          {remoteIds.map((id) => {
            const board = boards[id];
            return (
              <BoardRow
                key={id}
                board={board}
                columns={board.columnIds.map((c) => columns[c]).filter(Boolean)}
                onDelete={
                  board.role === "owner"
                    ? () => {
                        if (window.confirm(`Удалить доску «${board.title}» со всеми карточками?`)) deleteBoard(id);
                      }
                    : undefined
                }
              />
            );
          })}
        </ul>
      )}

      <p className="mt-6 text-[14px] text-ink-soft">
        <Link href="/boards/demo" className="font-medium text-cobalt">
          Демо-доска
        </Link>{" "}
        хранится только в этом браузере, на ней можно экспериментировать.
      </p>
    </main>
  );
}

function BoardRow({ board, columns, onDelete }: { board: Board; columns: Column[]; onDelete?: () => void }) {
  const total = columns.reduce((n, c) => n + c.cardIds.length, 0);
  const max = Math.max(1, ...columns.map((c) => c.cardIds.length));
  const overloaded = columns.filter((c) => wipStatus(c.cardIds.length, c.wipLimit) === "over");

  return (
    <li className="group relative flex items-center gap-5 py-4">
      {/* Мини-диаграмма загрузки колонок */}
      <div className="flex h-10 w-16 shrink-0 items-end gap-1" aria-hidden>
        {columns.slice(0, 6).map((c) => (
          <span
            key={c.id}
            className={clsx(
              "flex-1 rounded-sm",
              wipStatus(c.cardIds.length, c.wipLimit) === "over" ? "bg-signal" : "bg-ink/25",
            )}
            style={{ height: `${Math.max(12, (c.cardIds.length / max) * 100)}%` }}
          />
        ))}
      </div>

      <div className="min-w-0 flex-1">
        <h2 className="truncate text-[16px] font-semibold">
          <Link href={`/boards/${board.id}`} className="after:absolute after:inset-0 hover:text-cobalt">
            {board.title}
          </Link>
        </h2>
        <p className="mt-0.5 text-[13px] text-ink-soft">
          {total} {plural(total, "карточка", "карточки", "карточек")}, {columns.length}{" "}
          {plural(columns.length, "колонка", "колонки", "колонок")}
          {overloaded.length > 0 && (
            <span className="ml-2 rounded bg-signal-soft px-1.5 py-px text-ink">
              Перегружено: {overloaded.map((c) => c.title).join(", ")}
            </span>
          )}
        </p>
        <p className="mt-0.5 text-[12px] text-ink-faint">
          Изменено {updatedFormatter.format(new Date(board.updatedAt))}
        </p>
      </div>

      {onDelete && (
        <button
          type="button"
          onClick={onDelete}
          aria-label={`Удалить доску «${board.title}»`}
          className="relative z-10 rounded-md p-2 text-ink-faint opacity-0 group-hover:opacity-100 hover:bg-alarm-soft hover:text-alarm focus:opacity-100 [@media(hover:none)]:opacity-100"
        >
          <Trash2 size={16} aria-hidden />
        </button>
      )}
    </li>
  );
}

function plural(n: number, one: string, few: string, many: string) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}
