"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { acceptInvite, getInvite, type InvitePreview } from "@/lib/remote";
import { ROLE_LABEL } from "../board/MembersDialog";

type State = { kind: "loading" } | { kind: "invalid" } | { kind: "error" } | { kind: "ready"; invite: InvitePreview };

const ROLE_HINT = {
  owner: "полный доступ",
  editor: "сможете менять карточки и колонки",
  viewer: "сможете смотреть доску",
} as const;

export function InviteView({ token }: { token: string }) {
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getInvite(token)
      .then((invite) => {
        if (cancelled) return;
        if (!invite) setState({ kind: "invalid" });
        else if (invite.alreadyMember) router.replace(`/boards/${invite.boardId}`);
        else setState({ kind: "ready", invite });
      })
      .catch((e) => {
        console.error(e);
        if (!cancelled) setState({ kind: "error" });
      });
    return () => {
      cancelled = true;
    };
  }, [token, router]);

  async function join() {
    setJoining(true);
    setJoinError(null);
    try {
      const boardId = await acceptInvite(token);
      router.replace(`/boards/${boardId}`);
    } catch (e) {
      console.error(e);
      setJoinError("Не получилось присоединиться: ссылка устарела или её отозвали. Попросите новую.");
      setJoining(false);
    }
  }

  return (
    <div className="w-full max-w-sm rounded-xl bg-paper p-6 shadow-card">
      {state.kind === "loading" && (
        <div aria-busy="true" className="flex flex-col gap-3">
          <div className="h-6 w-3/4 animate-pulse rounded bg-wall-deep" />
          <div className="h-4 w-full animate-pulse rounded bg-wall-deep" />
          <div className="h-10 w-full animate-pulse rounded bg-wall-deep" />
        </div>
      )}

      {state.kind === "invalid" && (
        <>
          <h1 className="font-display text-[20px] font-medium">Ссылка не работает</h1>
          <p className="mt-2 text-[14px] text-ink-soft">
            Приглашение устарело или его отозвали. Попросите владельца доски прислать новую ссылку.
          </p>
          <Link href="/boards" className="mt-4 inline-block font-medium text-cobalt">
            К моим доскам
          </Link>
        </>
      )}

      {state.kind === "error" && (
        <>
          <h1 className="font-display text-[20px] font-medium">Не удалось открыть приглашение</h1>
          <p className="mt-2 text-[14px] text-ink-soft">Проверьте подключение к интернету и обновите страницу.</p>
        </>
      )}

      {state.kind === "ready" && (
        <>
          <p className="text-[14px] text-ink-soft">{state.invite.inviterName} приглашает вас в доску</p>
          <h1 className="mt-1 font-display text-[22px] leading-tight font-medium">{state.invite.boardTitle}</h1>
          <p className="mt-3 text-[14px]">
            Роль: <span className="font-medium">{ROLE_LABEL[state.invite.role].toLowerCase()}</span>
            <span className="text-ink-soft"> — {ROLE_HINT[state.invite.role]}</span>
          </p>
          {joinError && (
            <p role="alert" className="mt-3 rounded-md bg-alarm-soft px-3 py-2 text-[14px]">
              {joinError}
            </p>
          )}
          <button
            type="button"
            onClick={join}
            disabled={joining}
            className="mt-5 w-full rounded-md bg-cobalt py-2.5 text-[15px] font-medium text-on-cobalt hover:bg-cobalt-deep disabled:opacity-60"
          >
            {joining ? "Присоединяемся…" : "Присоединиться к доске"}
          </button>
        </>
      )}
    </div>
  );
}
