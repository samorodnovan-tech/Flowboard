"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { Card, Label } from "@/lib/types";
import { CardTile } from "./CardTile";

interface Props {
  card: Card;
  labels: Label[];
  disabled: boolean;
  onOpen: (cardId: string) => void;
}

export function SortableCard({ card, labels, disabled, onOpen }: Props) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: card.id,
    data: { type: "card", columnId: card.columnId },
    disabled,
  });

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className="list-none"
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-roledescription="карточка"
        aria-label={`${card.title}. Enter — открыть, пробел — взять для перемещения`}
        onClick={() => onOpen(card.id)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            onOpen(card.id);
            return;
          }
          listeners?.onKeyDown?.(e);
        }}
        className="block w-full cursor-grab touch-manipulation rounded-md active:cursor-grabbing"
      >
        <CardTile card={card} labels={labels} ghost={isDragging} />
      </button>
    </li>
  );
}
