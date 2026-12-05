"use client";

import clsx from "clsx";
import { type RefObject, useEffect, useState } from "react";
import type { Column } from "@/lib/types";

interface Props {
  columns: Column[];
  scrollerRef: RefObject<HTMLDivElement | null>;
}

/**
 * Переключатель колонок для телефона: на узком экране видна одна колонка,
 * а здесь — все сразу, с числом карточек. Текущая колонка подсвечена.
 */
export function ColumnNav({ columns, scrollerRef }: Props) {
  const [current, setCurrent] = useState<string | null>(columns[0]?.id ?? null);
  const key = columns.map((c) => c.id).join(",");

  useEffect(() => {
    const root = scrollerRef.current;
    if (!root) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        const id = (visible[0]?.target as HTMLElement | undefined)?.dataset.columnId;
        if (id) setCurrent(id);
      },
      { root, threshold: [0.55] },
    );
    root.querySelectorAll("[data-column-id]").forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [key, scrollerRef]);

  // Прокручиваем только ленту колонок: scrollIntoView сдвинул бы и саму страницу.
  const show = (id: string) => {
    const root = scrollerRef.current;
    const el = root?.querySelector<HTMLElement>(`[data-column-id="${id}"]`);
    if (!root || !el) return;
    const left = el.getBoundingClientRect().left - root.getBoundingClientRect().left + root.scrollLeft;
    root.scrollTo({ left: left - parseFloat(getComputedStyle(root).paddingLeft), behavior: "smooth" });
  };

  if (columns.length < 2) return null;

  return (
    <nav aria-label="Колонки" className="sm:hidden">
      <ul className="flex gap-1.5 overflow-x-auto px-4 pb-3 [scrollbar-width:none]">
        {columns.map((column) => {
          const active = column.id === current;
          return (
            <li key={column.id} className="shrink-0">
              <button
                type="button"
                aria-current={active ? "true" : undefined}
                onClick={() => show(column.id)}
                className={clsx(
                  "flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] whitespace-nowrap transition-colors",
                  active ? "bg-ink text-wall" : "bg-wall-deep text-ink-soft",
                )}
              >
                {column.title}
                <span className={clsx("tabular-nums", active ? "opacity-70" : "text-ink-faint")}>
                  {column.cardIds.length}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
