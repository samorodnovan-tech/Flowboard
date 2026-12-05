"use client";

import type { RealtimePostgresChangesPayload } from "@supabase/supabase-js";
import { useEffect, useRef, useState } from "react";
import { currentUser } from "./remote";
import { useBoards } from "./store";
import { getSupabase } from "./supabase/client";

export interface OnlineUser {
  id: string;
  name: string;
  /** Это я (в другой вкладке тоже). */
  me: boolean;
}

const REFRESH_DELAY = 350;

/**
 * Подписка на изменения доски в Supabase Realtime и присутствие участников.
 *
 * Изменения не применяются по одному: по сигналу доска перечитывается целиком
 * (с задержкой, чтобы склеить пачку событий). Пока пользователь тащит карточку
 * или его собственные запросы ещё не дошли до сервера, перечитывание ждёт.
 */
export function useBoardRealtime(boardId: string, enabled: boolean, isDragging: () => boolean) {
  const [online, setOnline] = useState<OnlineUser[]>([]);
  const draggingRef = useRef(isDragging);

  useEffect(() => {
    draggingRef.current = isDragging;
  }, [isDragging]);

  useEffect(() => {
    if (!enabled) return;
    const supabase = getSupabase();
    let timer: number | undefined;
    let disposed = false;

    const refresh = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (disposed) return;
        if (draggingRef.current() || useBoards.getState().pendingSync > 0) return refresh();
        void useBoards.getState().loadBoard(boardId);
      }, REFRESH_DELAY);
    };

    /** DELETE-события нельзя отфильтровать по board_id — проверяем, наш ли это объект. */
    const refreshIfKnown =
      (kind: "cards" | "columns" | "labels") => (payload: RealtimePostgresChangesPayload<{ id: string }>) => {
        const id = (payload.old as { id?: string }).id;
        if (!id) return;
        const s = useBoards.getState();
        const known =
          kind === "labels" ? Boolean(s.boards[boardId]?.labels.some((l) => l.id === id)) : Boolean(s[kind][id]);
        if (known) refresh();
      };

    const channel = supabase.channel(`board:${boardId}`);
    const filter = `board_id=eq.${boardId}`;

    for (const table of ["cards", "columns", "labels"] as const) {
      channel
        .on("postgres_changes", { event: "INSERT", schema: "public", table, filter }, refresh)
        .on("postgres_changes", { event: "UPDATE", schema: "public", table, filter }, refresh)
        .on("postgres_changes", { event: "DELETE", schema: "public", table }, refreshIfKnown(table));
    }
    channel
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "boards", filter: `id=eq.${boardId}` },
        refresh,
      )
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "boards" }, (payload) => {
        if ((payload.old as { id?: string }).id === boardId) refresh();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "board_members", filter }, () => {
        useBoards.getState().bumpMembers();
        refresh();
      });

    // Присутствие: ключ — id пользователя, чтобы несколько вкладок считались одним человеком.
    void currentUser().then((me) => {
      if (disposed || !me) return;
      channel.on("presence", { event: "sync" }, () => {
        const state = channel.presenceState<{ id: string; name: string }>();
        const byId = new Map<string, OnlineUser>();
        for (const entries of Object.values(state)) {
          for (const u of entries) byId.set(u.id, { id: u.id, name: u.name, me: u.id === me.id });
        }
        const users = [...byId.values()];
        users.sort((a, b) => Number(b.me) - Number(a.me) || a.name.localeCompare(b.name, "ru"));
        setOnline(users);
      });
      let subscribedOnce = false;
      channel.subscribe((status) => {
        if (status !== "SUBSCRIBED") return;
        void channel.track({ id: me.id, name: me.name });
        // Переподключение после обрыва: пока канала не было, события могли потеряться.
        if (subscribedOnce) refresh();
        subscribedOnce = true;
      });
    });

    // Вернулась сеть или вкладка снова на экране (телефон мог «усыпить» соединение) — перечитываем доску.
    const onVisible = () => document.visibilityState === "visible" && refresh();
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      disposed = true;
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", onVisible);
      window.clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [boardId, enabled]);

  return online;
}
