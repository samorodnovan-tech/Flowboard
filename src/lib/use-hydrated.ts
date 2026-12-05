"use client";

import { useSyncExternalStore } from "react";
import { useBoards } from "./store";

let started = false;

function subscribe(onChange: () => void) {
  const unsubscribe = useBoards.persist.onFinishHydration(onChange);
  if (!started) {
    started = true;
    void useBoards.persist.rehydrate();
  }
  return unsubscribe;
}

/** true, когда состояние досок восстановлено из localStorage (только на клиенте). */
export function useHydrated() {
  return useSyncExternalStore(
    subscribe,
    () => useBoards.persist.hasHydrated(),
    () => false,
  );
}
