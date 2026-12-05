"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { type CardFeed, fetchCardFeed } from "./remote";
import { getSupabase } from "./supabase/client";

export type FeedStatus = "loading" | "ready" | "error";

const REFRESH_DELAY = 200;

/**
 * Комментарии и история одной карточки + подписка на их изменения в реальном времени.
 * Как и у доски, по событию лента перечитывается целиком.
 */
export function useCardFeed(cardId: string, enabled: boolean) {
  const [feed, setFeed] = useState<CardFeed>({ comments: [], activity: [] });
  const [status, setStatus] = useState<FeedStatus>("loading");
  const commentIds = useRef(new Set<string>());

  const apply = useCallback((data: CardFeed) => {
    commentIds.current = new Set(data.comments.map((c) => c.id));
    setFeed(data);
    setStatus("ready");
  }, []);

  const reload = useCallback(async () => {
    try {
      apply(await fetchCardFeed(cardId));
    } catch (e) {
      console.error(e);
      setStatus("error");
    }
  }, [apply, cardId]);

  useEffect(() => {
    if (!enabled) return;
    let disposed = false;
    let timer: number | undefined;

    fetchCardFeed(cardId)
      .then((data) => !disposed && apply(data))
      .catch((e) => {
        console.error(e);
        if (!disposed) setStatus("error");
      });

    const refresh = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (disposed) return;
        fetchCardFeed(cardId)
          .then((data) => !disposed && apply(data))
          .catch(console.error);
      }, REFRESH_DELAY);
    };

    const supabase = getSupabase();
    const filter = `card_id=eq.${cardId}`;
    const channel = supabase
      .channel(`card:${cardId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "card_comments", filter }, refresh)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "card_comments", filter }, refresh)
      // DELETE не фильтруется по card_id — проверяем, что комментарий из этой ленты.
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "card_comments" }, (payload) => {
        const id = (payload.old as { id?: string }).id;
        if (id && commentIds.current.has(id)) refresh();
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "card_activity", filter }, refresh)
      .subscribe();

    return () => {
      disposed = true;
      window.clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [apply, cardId, enabled]);

  return { feed, status, reload };
}
