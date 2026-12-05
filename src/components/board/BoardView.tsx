"use client";

import {
  closestCenter,
  closestCorners,
  type CollisionDetection,
  DndContext,
  type DragEndEvent,
  type DragOverEvent,
  DragOverlay,
  type DragStartEvent,
  KeyboardSensor,
  MeasuringStrategy,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { horizontalListSortingStrategy, SortableContext, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import clsx from "clsx";
import { Plus } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { matchesFilter, type CardFilter } from "@/lib/board-logic";
import { useBoards } from "@/lib/store";
import type { Card } from "@/lib/types";
import { useBoardRealtime } from "@/lib/use-board-realtime";
import { useHydrated } from "@/lib/use-hydrated";
import { BoardHeader } from "./BoardHeader";
import { CardDialog } from "./CardDialog";
import { CardTile } from "./CardTile";
import { ColumnNav } from "./ColumnNav";
import { ColumnLane } from "./ColumnLane";
import { MembersDialog } from "./MembersDialog";

export const DEMO_BOARD_ID = "demo";

export function BoardView({ boardId }: { boardId: string }) {
  return boardId === DEMO_BOARD_ID ? <DemoBoard /> : <RemoteBoard boardId={boardId} />;
}

/** Демо-доска живёт в localStorage и доступна без входа. */
function DemoBoard() {
  const hydrated = useHydrated();
  const board = useBoards((s) => s.boards[DEMO_BOARD_ID]);
  const resetDemo = useBoards((s) => s.resetDemo);

  if (!hydrated) return <BoardSkeleton />;
  if (!board) {
    return (
      <Message title="Демо-доска удалена" text="Её можно вернуть в исходное состояние.">
        <button type="button" onClick={resetDemo} className="rounded-md bg-cobalt px-4 py-2 font-medium text-on-cobalt">
          Вернуть демо-доску
        </button>
      </Message>
    );
  }
  return <Board boardId={DEMO_BOARD_ID} />;
}

/** Доска из Supabase: грузим при открытии. */
function RemoteBoard({ boardId }: { boardId: string }) {
  const status = useBoards((s) => s.boardStatus[boardId] ?? "idle");
  const exists = useBoards((s) => Boolean(s.boards[boardId]));
  const loadBoard = useBoards((s) => s.loadBoard);

  useEffect(() => {
    void loadBoard(boardId);
  }, [boardId, loadBoard]);

  if (status === "missing" || (status === "ready" && !exists)) {
    return (
      <Message title="Доска не найдена" text="Её удалили, или у вас нет к ней доступа.">
        <Link href="/boards" className="rounded-md bg-cobalt px-4 py-2 font-medium text-on-cobalt">
          К списку досок
        </Link>
      </Message>
    );
  }
  if (status === "error") {
    return (
      <Message title="Не удалось загрузить доску" text="Проверьте подключение к интернету и попробуйте ещё раз.">
        <button
          type="button"
          onClick={() => void loadBoard(boardId)}
          className="rounded-md bg-cobalt px-4 py-2 font-medium text-on-cobalt"
        >
          Повторить
        </button>
      </Message>
    );
  }
  if (!exists) return <BoardSkeleton />;
  return <Board boardId={boardId} />;
}

function Message({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
      <h1 className="font-display text-xl">{title}</h1>
      <p className="text-ink-soft">{text}</p>
      {children}
    </main>
  );
}

const announcements = {
  onDragStart: () => "Карточка взята. Стрелками выберите место, пробелом — положите, Escape — отмена.",
  onDragOver: () => "",
  onDragEnd: () => "Карточка перемещена.",
  onDragCancel: () => "Перемещение отменено.",
};

function Board({ boardId }: { boardId: string }) {
  const board = useBoards((s) => s.boards[boardId]);
  const columnsById = useBoards((s) => s.columns);
  const cardsById = useBoards((s) => s.cards);
  const { moveCard, moveColumn, addColumn, commitCardPosition } = useBoards.getState();
  const readOnly = board.role === "viewer";

  const [filter, setFilter] = useState<CardFilter>({ query: "", labelIds: [] });
  const [activeId, setActiveId] = useState<string | null>(null);
  const [membersOpen, setMembersOpen] = useState(false);
  const draggingRef = useRef(false);
  const scrollerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    draggingRef.current = activeId !== null;
  }, [activeId]);
  const isDragging = useCallback(() => draggingRef.current, []);
  const isRemoteBoard = board.source === "remote";
  const online = useBoardRealtime(boardId, isRemoteBoard, isDragging);
  const filtering = filter.query.trim() !== "" || filter.labelIds.length > 0;

  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const openCardId = searchParams.get("card");
  const openCard = (cardId: string) => router.push(`${pathname}?card=${cardId}`, { scroll: false });
  const closeCard = () => router.push(pathname, { scroll: false });

  const columns = board.columnIds.map((id) => columnsById[id]).filter(Boolean);
  const visibleCards: Record<string, Card[]> = {};
  for (const column of columns) {
    visibleCards[column.id] = column.cardIds
      .map((id) => cardsById[id])
      .filter((c): c is Card => Boolean(c) && matchesFilter(c, filter));
  }
  const nothingFound = Object.values(visibleCards).every((list) => list.length === 0);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const activeType = activeId ? (columnsById[activeId] ? "column" : "card") : null;

  /** Колонки сравниваем только с колонками, карточки — со всем. */
  const collisionDetection: CollisionDetection = (args) => {
    if (activeType === "column") {
      return closestCenter({
        ...args,
        droppableContainers: args.droppableContainers.filter((c) => c.data.current?.type === "column"),
      });
    }
    return closestCorners(args);
  };

  const columnOf = (id: string) => (columnsById[id] ? id : cardsById[id]?.columnId);

  function onDragStart({ active }: DragStartEvent) {
    setActiveId(String(active.id));
  }

  /** Перенос между колонками — сразу во время перетаскивания, чтобы место «раздвигалось». */
  function onDragOver({ active, over }: DragOverEvent) {
    if (!over || active.data.current?.type !== "card") return;
    const activeId = String(active.id);
    const overId = String(over.id);
    const from = columnOf(activeId);
    const to = columnOf(overId);
    if (!from || !to || from === to) return;

    const targetIds = columnsById[to].cardIds;
    const overIndex = targetIds.indexOf(overId);
    let index = overIndex >= 0 ? overIndex : targetIds.length;
    if (overIndex >= 0 && over.rect && active.rect.current.translated) {
      const below = active.rect.current.translated.top > over.rect.top + over.rect.height / 2;
      if (below) index += 1;
    }
    moveCard(activeId, to, index);
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    setActiveId(null);
    const activeId = String(active.id);
    const isCard = active.data.current?.type === "card";
    if (!over) {
      // Карточка могла уже перейти в другую колонку во время перетаскивания.
      if (isCard) commitCardPosition(activeId);
      return;
    }
    const overId = String(over.id);

    if (active.data.current?.type === "column") {
      const from = board.columnIds.indexOf(activeId);
      const to = board.columnIds.indexOf(overId);
      if (from >= 0 && to >= 0) moveColumn(board.id, from, to);
      return;
    }

    const column = columnOf(overId);
    if (column) {
      const ids = columnsById[column].cardIds;
      const index = ids.indexOf(overId);
      moveCard(activeId, column, index >= 0 ? index : ids.length);
    }
    commitCardPosition(activeId);
  }

  const activeCard = activeType === "card" && activeId ? cardsById[activeId] : null;
  const activeColumn = activeType === "column" && activeId ? columnsById[activeId] : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <BoardHeader
        board={board}
        filter={filter}
        onFilterChange={setFilter}
        online={online}
        onOpenMembers={isRemoteBoard ? () => setMembersOpen(true) : undefined}
      />

      <ColumnNav columns={columns} scrollerRef={scrollerRef} />

      {filtering && nothingFound && (
        <p role="status" className="mx-4 mb-3 rounded-md bg-wall-deep px-3 py-2 text-[14px] sm:mx-6">
          Ни одна карточка не подходит под фильтр. Измените запрос или сбросьте фильтр.
        </p>
      )}
      {filtering && !nothingFound && !readOnly && (
        <p className="px-4 pb-2 text-[13px] text-ink-soft sm:px-6">
          Пока включён фильтр, карточки нельзя перетаскивать — так порядок не перепутается.
        </p>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={collisionDetection}
        measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
        accessibility={{ announcements }}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={({ active }) => {
          setActiveId(null);
          if (active.data.current?.type === "card") commitCardPosition(String(active.id));
        }}
      >
        <div
          ref={scrollerRef}
          className={clsx(
            "relative flex min-h-0 flex-1 items-start gap-3 overflow-x-auto scroll-px-4 px-4 pb-6 sm:px-6",
            // На телефоне колонки «защёлкиваются» по одной; во время перетаскивания — нет, иначе мешает автопрокрутке.
            activeId ? "snap-none" : "snap-x snap-mandatory sm:snap-none",
          )}
        >
          <SortableContext items={board.columnIds} strategy={horizontalListSortingStrategy}>
            {columns.map((column) => (
              <ColumnLane
                key={column.id}
                column={column}
                cards={visibleCards[column.id] ?? []}
                totalCount={column.cardIds.length}
                labels={board.labels}
                dragDisabled={filtering || readOnly}
                readOnly={readOnly}
                onOpenCard={openCard}
              />
            ))}
          </SortableContext>
          {!readOnly && <AddColumn onAdd={(title) => addColumn(board.id, title)} />}
        </div>

        <DragOverlay dropAnimation={{ duration: 180, easing: "cubic-bezier(.2,.8,.2,1)" }}>
          {activeCard && (
            <div className="w-[272px]">
              <CardTile card={activeCard} labels={board.labels} lifted />
            </div>
          )}
          {activeColumn && (
            <div className="w-[288px] rounded-lg bg-wall-deep px-3 py-2.5 font-semibold shadow-lift">
              {activeColumn.title}
            </div>
          )}
        </DragOverlay>
      </DndContext>

      {openCardId && cardsById[openCardId] && (
        <CardDialog cardId={openCardId} board={board} readOnly={readOnly} onClose={closeCard} />
      )}
      {membersOpen && (
        <MembersDialog
          board={board}
          onlineIds={new Set(online.map((u) => u.id))}
          onClose={() => setMembersOpen(false)}
        />
      )}
    </div>
  );
}

function AddColumn({ onAdd }: { onAdd: (title: string) => void }) {
  const [title, setTitle] = useState("");
  return (
    <form
      className="w-[min(320px,calc(100vw-48px))] shrink-0 snap-start sm:w-[288px]"
      onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim()) return;
        onAdd(title);
        setTitle("");
      }}
    >
      <label className="relative flex items-center gap-2 rounded-lg border-2 border-dashed border-ink/15 px-3 py-2 focus-within:border-cobalt">
        <Plus size={16} aria-hidden className="shrink-0 text-ink-soft" />
        <span className="sr-only">Новая колонка</span>
        <input
          value={title}
          maxLength={60}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Новая колонка"
          className="min-w-0 flex-1 bg-transparent py-0.5 text-[14px] outline-none placeholder:text-ink-soft"
        />
      </label>
    </form>
  );
}

function BoardSkeleton() {
  return (
    <div className="flex flex-1 flex-col gap-4 px-4 py-5 sm:px-6" aria-busy="true" aria-label="Загрузка доски">
      <div className="h-7 w-64 animate-pulse rounded bg-wall-deep" />
      <div className="flex gap-3">
        {[5, 3, 2, 4].map((n, i) => (
          <div key={i} className="flex w-[288px] shrink-0 flex-col gap-2 rounded-lg bg-wall-deep/70 p-2">
            <div className="h-5 w-24 rounded bg-ink/10" />
            {Array.from({ length: n }, (_, j) => (
              <div key={j} className="h-16 animate-pulse rounded-md bg-paper/70" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
