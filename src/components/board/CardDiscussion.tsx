"use client";

import clsx from "clsx";
import {
  ArrowRight,
  CalendarDays,
  CheckSquare,
  type LucideIcon,
  Pencil,
  Plus,
  Square,
  Tag,
  Trash2,
} from "lucide-react";
import { useEffect, useState } from "react";
import { exactTime, formatDue, formatRelative } from "@/lib/board-logic";
import {
  addComment,
  type CardActivity,
  type CardComment,
  currentUser,
  deleteComment,
  editComment,
} from "@/lib/remote";
import type { Board } from "@/lib/types";
import { useCardFeed } from "@/lib/use-card-feed";
import { useNow } from "@/lib/use-now";
import { Avatar } from "../ui/Avatar";

const MAX_LENGTH = 4000;

interface Props {
  cardId: string;
  board: Board;
  readOnly: boolean;
}

type FeedItem = { type: "comment"; at: string; comment: CardComment } | { type: "activity"; at: string; activity: CardActivity };

export function CardDiscussion({ cardId, board, readOnly }: Props) {
  const { feed, status, reload } = useCardFeed(cardId, true);
  const [showHistory, setShowHistory] = useState(true);
  const [meId, setMeId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const now = useNow();

  useEffect(() => {
    let cancelled = false;
    currentUser().then((me) => !cancelled && setMeId(me?.id ?? null));
    return () => {
      cancelled = true;
    };
  }, []);

  async function run(action: () => Promise<unknown>, failure: string) {
    setError(null);
    try {
      await action();
      await reload();
      return true;
    } catch (e) {
      console.error(e);
      setError(failure);
      return false;
    }
  }

  const items: FeedItem[] = [
    ...feed.comments.map((comment): FeedItem => ({ type: "comment", at: comment.createdAt, comment })),
    ...(showHistory
      ? feed.activity.map((activity): FeedItem => ({ type: "activity", at: activity.createdAt, activity }))
      : []),
  ].sort((a, b) => b.at.localeCompare(a.at));

  const isOwner = board.role === "owner";

  return (
    <section aria-labelledby="discussion-title" className="border-t border-ink/10 pt-5">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h3 id="discussion-title" className="text-[13px] font-semibold">
          Обсуждение
          {feed.comments.length > 0 && (
            <span className="ml-1.5 font-normal text-ink-soft tabular-nums">{feed.comments.length}</span>
          )}
        </h3>
        <button
          type="button"
          aria-pressed={showHistory}
          onClick={() => setShowHistory((v) => !v)}
          className="rounded-md px-2 py-1 text-[13px] text-cobalt hover:bg-cobalt/10"
        >
          {showHistory ? "Скрыть историю" : "Показать историю"}
        </button>
      </div>

      {!readOnly && (
        <Composer
          onSubmit={(body) => run(() => addComment(cardId, body), "Не удалось отправить комментарий.")}
        />
      )}

      {error && (
        <p role="alert" className="mt-3 rounded-md bg-alarm-soft px-3 py-2 text-[14px]">
          {error}
        </p>
      )}

      {status === "loading" && (
        <div className="mt-4 flex flex-col gap-3" aria-busy>
          {[0, 1].map((i) => (
            <div key={i} className="h-12 animate-pulse rounded-md bg-wall-deep" />
          ))}
        </div>
      )}
      {status === "error" && (
        <p className="mt-4 text-[14px] text-ink-soft">
          Не удалось загрузить обсуждение.{" "}
          <button type="button" onClick={() => void reload()} className="text-cobalt underline">
            Повторить
          </button>
        </p>
      )}
      {status === "ready" && items.length === 0 && (
        <p className="mt-4 text-[14px] text-ink-soft">
          {showHistory ? "Здесь появятся комментарии и изменения карточки." : "Комментариев пока нет."}
        </p>
      )}

      {status === "ready" && items.length > 0 && (
        <ol className="mt-4 flex flex-col gap-3">
          {items.map((item) =>
            item.type === "comment" ? (
              <CommentItem
                key={`c-${item.comment.id}`}
                comment={item.comment}
                now={now}
                canEdit={!readOnly && item.comment.authorId === meId}
                canDelete={item.comment.authorId === meId || isOwner}
                onEdit={(body) => run(() => editComment(item.comment.id, body), "Не удалось сохранить комментарий.")}
                onDelete={() => {
                  if (window.confirm("Удалить комментарий?")) {
                    void run(() => deleteComment(item.comment.id), "Не удалось удалить комментарий.");
                  }
                }}
              />
            ) : (
              <ActivityItem key={`a-${item.activity.id}`} activity={item.activity} now={now} />
            ),
          )}
        </ol>
      )}
    </section>
  );
}

function Composer({ onSubmit }: { onSubmit: (body: string) => Promise<boolean> }) {
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const empty = body.trim() === "";

  async function submit() {
    if (empty || busy) return;
    setBusy(true);
    if (await onSubmit(body)) setBody("");
    setBusy(false);
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className="flex flex-col gap-2"
    >
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            void submit();
          }
        }}
        rows={2}
        maxLength={MAX_LENGTH}
        placeholder="Написать комментарий"
        aria-label="Новый комментарий"
        aria-describedby="comment-hint"
        className="field-sizing-content min-h-16 resize-none rounded-md border border-ink/15 bg-wall px-3 py-2 text-[14px] leading-relaxed placeholder:text-ink-faint"
      />
      <div className="flex items-center justify-between gap-3">
        <span id="comment-hint" className="text-[12px] text-ink-faint">
          Ctrl + Enter или ⌘ + Enter — отправить
        </span>
        <button
          type="submit"
          disabled={empty || busy}
          className="rounded-md bg-cobalt px-3 py-1.5 text-[13px] font-medium text-on-cobalt hover:bg-cobalt-deep disabled:opacity-50"
        >
          {busy ? "Отправляем…" : "Отправить"}
        </button>
      </div>
    </form>
  );
}

function Time({ iso, now }: { iso: string; now: number }) {
  return (
    <time dateTime={iso} title={exactTime.format(new Date(iso))} className="text-ink-soft">
      {formatRelative(iso, now)}
    </time>
  );
}

function CommentItem({
  comment,
  now,
  canEdit,
  canDelete,
  onEdit,
  onDelete,
}: {
  comment: CardComment;
  now: number;
  canEdit: boolean;
  canDelete: boolean;
  onEdit: (body: string) => Promise<boolean>;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(comment.body);

  async function save() {
    if (!draft.trim()) return;
    if (draft.trim() === comment.body || (await onEdit(draft))) setEditing(false);
  }

  return (
    <li className="flex gap-3">
      <Avatar id={comment.authorId} name={comment.authorName} size={28} />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-baseline gap-x-2 text-[13px]">
          <span className="font-semibold">{comment.authorName}</span>
          <Time iso={comment.createdAt} now={now} />
          {comment.editedAt && (
            <span className="text-ink-faint" title={`Изменён ${exactTime.format(new Date(comment.editedAt))}`}>
              (изменён)
            </span>
          )}
        </p>

        {editing ? (
          <div className="mt-1 flex flex-col gap-2">
            <textarea
              autoFocus
              value={draft}
              maxLength={MAX_LENGTH}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  void save();
                }
                if (e.key === "Escape") {
                  e.stopPropagation();
                  e.preventDefault();
                  setEditing(false);
                }
              }}
              aria-label="Текст комментария"
              className="field-sizing-content min-h-16 resize-none rounded-md border border-cobalt bg-paper px-3 py-2 text-[14px] leading-relaxed outline-none"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void save()}
                className="rounded-md bg-cobalt px-3 py-1 text-[13px] font-medium text-on-cobalt hover:bg-cobalt-deep"
              >
                Сохранить
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-md px-3 py-1 text-[13px] text-ink-soft hover:bg-ink/5"
              >
                Отмена
              </button>
            </div>
          </div>
        ) : (
          <p className="mt-1 rounded-md bg-wall px-3 py-2 text-[14px] leading-relaxed break-words whitespace-pre-wrap">
            {comment.body}
          </p>
        )}

        {!editing && (canEdit || canDelete) && (
          <div className="mt-1 flex gap-1 text-[12px]">
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  setDraft(comment.body);
                  setEditing(true);
                }}
                className="rounded px-1.5 py-0.5 text-ink-soft hover:bg-ink/5 hover:text-ink"
              >
                Изменить
              </button>
            )}
            {canDelete && (
              <button
                type="button"
                onClick={onDelete}
                className="rounded px-1.5 py-0.5 text-ink-soft hover:bg-alarm-soft hover:text-alarm"
              >
                Удалить
              </button>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

const ACTIVITY_ICON: Record<CardActivity["kind"], LucideIcon> = {
  created: Plus,
  moved: ArrowRight,
  renamed: Pencil,
  due_changed: CalendarDays,
  described: Pencil,
  label_added: Tag,
  label_removed: Tag,
  checklist_added: Plus,
  checklist_done: CheckSquare,
  checklist_undone: Square,
  checklist_removed: Trash2,
};

/** Без глагола в прошедшем времени от лица автора — так не нужно угадывать род. */
export function describeActivity({ kind, data }: Pick<CardActivity, "kind" | "data">): string {
  const q = (v: string | null | undefined) => `«${v ?? "?"}»`;
  switch (kind) {
    case "created":
      return data.column ? `Карточка создана в колонке ${q(data.column)}` : "Карточка создана";
    case "moved":
      return `Перенесена из ${q(data.from)} в ${q(data.to)}`;
    case "renamed":
      return `Переименована из ${q(data.from)} в ${q(data.to)}`;
    case "due_changed":
      if (!data.to) return "Срок снят";
      if (!data.from) return `Назначен срок: ${formatDue(data.to)}`;
      return `Срок перенесён с ${formatDue(data.from)} на ${formatDue(data.to)}`;
    case "described":
      return "Изменено описание";
    case "label_added":
      return `Добавлена метка ${q(data.label)}`;
    case "label_removed":
      return `Снята метка ${q(data.label)}`;
    case "checklist_added":
      return `Добавлен пункт ${q(data.text)}`;
    case "checklist_done":
      return `Выполнен пункт ${q(data.text)}`;
    case "checklist_undone":
      return `Пункт ${q(data.text)} снова открыт`;
    case "checklist_removed":
      return `Удалён пункт ${q(data.text)}`;
  }
}

function ActivityItem({ activity, now }: { activity: CardActivity; now: number }) {
  const Icon = ACTIVITY_ICON[activity.kind];
  return (
    <li className="flex gap-3 text-[13px]">
      <span className="flex size-7 shrink-0 items-center justify-center" aria-hidden>
        <Icon size={14} className={clsx("text-ink-faint", activity.kind === "checklist_done" && "text-ok")} />
      </span>
      <p className="min-w-0 flex-1 pt-1 leading-snug">
        <span className="text-ink">{describeActivity(activity)}</span>
        <span className="text-ink-soft">
          {" "}
          · {activity.actorName}, <Time iso={activity.createdAt} now={now} />
        </span>
      </p>
    </li>
  );
}
