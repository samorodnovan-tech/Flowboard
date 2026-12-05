import clsx from "clsx";
import { AlignLeft, CalendarDays, CheckSquare, MessageSquare } from "lucide-react";
import { checklistProgress, dueState, formatDue } from "@/lib/board-logic";
import { LABEL_STYLES } from "@/lib/labels";
import type { Card, Label } from "@/lib/types";

const DUE_STYLES = {
  overdue: "bg-alarm text-white",
  today: "bg-signal text-[#3d2d00]",
  soon: "bg-signal-soft text-ink",
  later: "text-ink-soft",
  none: "",
} as const;

const DUE_HINT = {
  overdue: "просрочено",
  today: "сегодня",
  soon: "скоро",
  later: "",
  none: "",
} as const;

export interface CardTileProps {
  card: Card;
  labels: Label[];
  lifted?: boolean;
  ghost?: boolean;
}

/** Внешний вид карточки без логики перетаскивания — используется и на доске, и на лендинге. */
export function CardTile({ card, labels, lifted, ghost }: CardTileProps) {
  const cardLabels = card.labelIds
    .map((id) => labels.find((l) => l.id === id))
    .filter((l): l is Label => Boolean(l));
  const due = dueState(card.dueDate);
  const { done, total } = checklistProgress(card);
  const complete = total > 0 && done === total;
  const comments = card.commentCount ?? 0;

  return (
    <div
      className={clsx(
        "relative rounded-md border border-ink/8 bg-paper px-3 pt-2.5 pb-2 text-left shadow-card transition-shadow",
        lifted && "rotate-[1.5deg] shadow-lift",
        ghost && "opacity-35",
      )}
    >
      {cardLabels.length > 0 && (
        <ul className="mb-1.5 flex flex-wrap gap-1" aria-label="Метки">
          {cardLabels.map((label) => (
            <li
              key={label.id}
              className={clsx("rounded px-1.5 py-px text-[11px] font-medium", LABEL_STYLES[label.color].chip)}
            >
              {label.name}
            </li>
          ))}
        </ul>
      )}

      <p className="text-[14px] leading-snug font-medium text-ink">{card.title}</p>

      {(card.dueDate || total > 0 || card.description || comments > 0) && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px] text-ink-soft">
          {card.dueDate && (
            <span
              className={clsx("inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium", DUE_STYLES[due])}
              title={DUE_HINT[due] ? `Срок: ${DUE_HINT[due]}` : "Срок"}
            >
              <CalendarDays aria-hidden size={13} />
              {formatDue(card.dueDate)}
              {DUE_HINT[due] && <span className="sr-only">, {DUE_HINT[due]}</span>}
            </span>
          )}
          {total > 0 && (
            <span
              className={clsx("inline-flex items-center gap-1", complete && "font-medium text-ok")}
              title="Чек-лист"
            >
              <CheckSquare aria-hidden size={13} />
              {done}/{total}
            </span>
          )}
          {comments > 0 && (
            <span className="inline-flex items-center gap-1" title="Комментарии">
              <MessageSquare aria-hidden size={13} />
              <span className="sr-only">Комментарии: </span>
              {comments}
            </span>
          )}
          {card.description && (
            <span title="Есть описание">
              <AlignLeft aria-hidden size={13} />
              <span className="sr-only">Есть описание</span>
            </span>
          )}
        </div>
      )}
    </div>
  );
}
