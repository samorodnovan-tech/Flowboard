"use client";

import { X } from "lucide-react";
import { useEffect } from "react";
import { useBoards } from "@/lib/store";

/** Сообщение о неудачном сохранении. Само исчезает через 6 секунд. */
export function SyncErrorToast() {
  const error = useBoards((s) => s.syncError);
  const dismiss = useBoards((s) => s.dismissSyncError);

  useEffect(() => {
    if (!error) return;
    const timer = window.setTimeout(dismiss, 6000);
    return () => window.clearTimeout(timer);
  }, [error, dismiss]);

  if (!error) return null;
  return (
    <div
      role="alert"
      className="fixed bottom-5 left-1/2 z-50 flex w-[min(440px,calc(100vw-24px))] -translate-x-1/2 items-start gap-3 rounded-lg bg-ink px-4 py-3 text-[14px] text-wall shadow-lift"
    >
      <p className="flex-1">{error}</p>
      <button type="button" onClick={dismiss} aria-label="Закрыть сообщение" className="rounded p-0.5 opacity-70 hover:opacity-100">
        <X size={16} aria-hidden />
      </button>
    </div>
  );
}
