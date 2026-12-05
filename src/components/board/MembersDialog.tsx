"use client";

import { Check, Copy, Link2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  createInvite,
  currentUser,
  fetchInvites,
  fetchMembers,
  type Invite,
  type Member,
  removeMember,
  revokeInvite,
  setMemberRole,
} from "@/lib/remote";
import { useBoards } from "@/lib/store";
import type { Board, BoardRole } from "@/lib/types";
import { Avatar } from "../ui/Avatar";

export const ROLE_LABEL: Record<BoardRole, string> = {
  owner: "Владелец",
  editor: "Редактор",
  viewer: "Наблюдатель",
};

const ROLE_HINT: Record<Exclude<BoardRole, "owner">, string> = {
  editor: "может менять карточки и колонки",
  viewer: "только смотрит",
};

const expiryFormatter = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long" });

interface Props {
  board: Board;
  onlineIds: Set<string>;
  onClose: () => void;
}

async function loadAll(boardId: string, isOwner: boolean) {
  const [members, invites, me] = await Promise.all([
    fetchMembers(boardId),
    isOwner ? fetchInvites(boardId) : Promise.resolve([] as Invite[]),
    currentUser(),
  ]);
  return { members, invites, meId: me?.id ?? null };
}

export function MembersDialog({ board, onlineIds, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const membersVersion = useBoards((s) => s.membersVersion);
  const [members, setMembers] = useState<Member[] | null>(null);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [meId, setMeId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [inviteRole, setInviteRole] = useState<Invite["role"]>("editor");
  const [creating, setCreating] = useState(false);
  const isOwner = board.role === "owner";

  const apply = useCallback((data: Awaited<ReturnType<typeof loadAll>>) => {
    setMembers(data.members);
    setInvites(data.invites);
    setMeId(data.meId);
  }, []);

  const reload = useCallback(async () => apply(await loadAll(board.id, isOwner)), [apply, board.id, isOwner]);

  useEffect(() => {
    let cancelled = false;
    loadAll(board.id, isOwner)
      .then((data) => !cancelled && apply(data))
      .catch((e) => {
        console.error(e);
        if (!cancelled) setError("Не удалось загрузить участников.");
      });
    return () => {
      cancelled = true;
    };
  }, [apply, board.id, isOwner, membersVersion]);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  async function run(action: () => Promise<unknown>, failure: string) {
    setError(null);
    try {
      await action();
      await reload();
    } catch (e) {
      console.error(e);
      setError(failure);
    }
  }

  async function onCreateInvite() {
    setCreating(true);
    await run(() => createInvite(board.id, inviteRole), "Не удалось создать ссылку.");
    setCreating(false);
  }

  async function onLeave() {
    if (!meId || !window.confirm(`Выйти из доски «${board.title}»? Вернуться можно будет только по новому приглашению.`)) {
      return;
    }
    await run(async () => {
      await removeMember(board.id, meId);
      router.push("/boards");
    }, "Не удалось выйти из доски.");
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby="members-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) ref.current?.close();
      }}
      className="m-auto w-[min(560px,calc(100vw-24px))] rounded-xl bg-paper p-0 text-ink shadow-lift"
    >
      <div className="flex flex-col gap-5 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="members-title" className="font-display text-[19px] font-medium">
              Участники
            </h2>
            <p className="text-[13px] text-ink-soft">Доска «{board.title}»</p>
          </div>
          <button
            type="button"
            onClick={() => ref.current?.close()}
            aria-label="Закрыть"
            className="rounded-md p-1.5 text-ink-soft hover:bg-ink/5 hover:text-ink"
          >
            <X size={18} aria-hidden />
          </button>
        </div>

        {error && (
          <p role="alert" className="rounded-md bg-alarm-soft px-3 py-2 text-[14px]">
            {error}
          </p>
        )}

        <ul className="flex flex-col divide-y divide-ink/8" aria-busy={!members}>
          {!members &&
            [0, 1].map((i) => <li key={i} className="my-1.5 h-10 animate-pulse rounded-md bg-wall-deep" />)}
          {members?.map((m) => (
            <li key={m.userId} className="flex items-center gap-3 py-2.5">
              <span className="relative">
                <Avatar id={m.userId} name={m.name} size={32} />
                {onlineIds.has(m.userId) && (
                  <span
                    className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full bg-ok ring-2 ring-paper"
                    title="Сейчас на доске"
                  />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-medium">
                  {m.name}
                  {m.userId === meId && <span className="font-normal text-ink-soft"> (вы)</span>}
                </p>
                {onlineIds.has(m.userId) && <p className="text-[12px] text-ok">сейчас на доске</p>}
              </div>

              {isOwner && m.role !== "owner" ? (
                <>
                  <label className="sr-only" htmlFor={`role-${m.userId}`}>
                    Роль участника {m.name}
                  </label>
                  <select
                    id={`role-${m.userId}`}
                    value={m.role}
                    onChange={(e) =>
                      run(
                        () => setMemberRole(board.id, m.userId, e.target.value as Invite["role"]),
                        "Не удалось изменить роль.",
                      )
                    }
                    className="rounded-md border border-ink/15 bg-wall px-2 py-1 text-[13px]"
                  >
                    <option value="editor">{ROLE_LABEL.editor}</option>
                    <option value="viewer">{ROLE_LABEL.viewer}</option>
                  </select>
                  <button
                    type="button"
                    aria-label={`Убрать ${m.name} из доски`}
                    onClick={() => {
                      if (window.confirm(`Убрать ${m.name} из доски?`)) {
                        void run(() => removeMember(board.id, m.userId), "Не удалось убрать участника.");
                      }
                    }}
                    className="rounded-md p-1.5 text-ink-faint hover:bg-alarm-soft hover:text-alarm"
                  >
                    <X size={15} aria-hidden />
                  </button>
                </>
              ) : (
                <span className="text-[13px] text-ink-soft">{ROLE_LABEL[m.role]}</span>
              )}
            </li>
          ))}
        </ul>

        {isOwner ? (
          <section aria-labelledby="invite-title" className="rounded-lg bg-wall p-4">
            <h3 id="invite-title" className="text-[14px] font-semibold">
              Пригласить по ссылке
            </h3>
            <p className="mt-0.5 text-[13px] text-ink-soft">
              Отправьте ссылку коллеге. Она действует 7 дней, по ней можно войти или зарегистрироваться.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <label className="sr-only" htmlFor="invite-role">
                Роль для приглашённых
              </label>
              <select
                id="invite-role"
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as Invite["role"])}
                className="rounded-md border border-ink/15 bg-paper px-2 py-1.5 text-[14px]"
              >
                <option value="editor">
                  {ROLE_LABEL.editor} — {ROLE_HINT.editor}
                </option>
                <option value="viewer">
                  {ROLE_LABEL.viewer} — {ROLE_HINT.viewer}
                </option>
              </select>
              <button
                type="button"
                onClick={onCreateInvite}
                disabled={creating}
                className="flex items-center gap-1.5 rounded-md bg-cobalt px-3 py-1.5 text-[14px] font-medium text-on-cobalt hover:bg-cobalt-deep disabled:opacity-60"
              >
                <Link2 size={15} aria-hidden /> {creating ? "Создаём…" : "Создать ссылку"}
              </button>
            </div>

            {invites.length > 0 && (
              <ul className="mt-4 flex flex-col gap-2">
                {invites.map((invite) => (
                  <InviteRow
                    key={invite.id}
                    invite={invite}
                    onRevoke={() => run(() => revokeInvite(invite.id), "Не удалось отозвать ссылку.")}
                  />
                ))}
              </ul>
            )}
          </section>
        ) : (
          <div className="flex items-center justify-between gap-3 border-t border-ink/10 pt-4 text-[13px] text-ink-soft">
            <span>Приглашать участников может владелец доски.</span>
            <button type="button" onClick={onLeave} className="rounded-md px-2 py-1 text-alarm hover:bg-alarm-soft">
              Выйти из доски
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
}

function InviteRow({ invite, onRevoke }: { invite: Invite; onRevoke: () => void }) {
  const [copied, setCopied] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const url = `${window.location.origin}/invite/${invite.token}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Буфер обмена недоступен (например, во встроенном браузере) — выделяем ссылку для Cmd+C.
      inputRef.current?.select();
    }
  }

  return (
    <li className="rounded-md border border-ink/10 bg-paper p-2.5">
      <div className="flex items-center gap-2">
        <input
          ref={inputRef}
          readOnly
          value={url}
          aria-label="Ссылка-приглашение"
          onFocus={(e) => e.currentTarget.select()}
          className="min-w-0 flex-1 truncate rounded bg-wall px-2 py-1 font-mono text-[12px] text-ink-soft"
        />
        <button
          type="button"
          onClick={copy}
          className="flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[13px] font-medium text-cobalt hover:bg-cobalt/10"
        >
          {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
          {copied ? "Скопировано" : "Копировать"}
        </button>
      </div>
      <div className="mt-1.5 flex items-center justify-between text-[12px] text-ink-soft">
        <span>
          {ROLE_LABEL[invite.role]} · до {expiryFormatter.format(new Date(invite.expiresAt))}
        </span>
        <button type="button" onClick={onRevoke} className="rounded px-1.5 py-0.5 text-alarm hover:bg-alarm-soft">
          Отозвать
        </button>
      </div>
    </li>
  );
}
