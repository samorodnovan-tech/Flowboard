"use client";

import { useSyncExternalStore } from "react";

const MINUTE = 60_000;

function subscribe(onChange: () => void) {
  const id = window.setInterval(onChange, MINUTE);
  return () => window.clearInterval(id);
}

/** Текущее время с точностью до минуты: компонент перерисовывается раз в минуту, а не на каждый рендер. */
const getSnapshot = () => Math.floor(Date.now() / MINUTE) * MINUTE;

export function useNow() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
