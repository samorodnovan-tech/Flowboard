"use client";

import { WifiOff } from "lucide-react";
import { useOnline } from "@/lib/use-online";

/** Полоса сверху, пока нет сети: правки в это время не сохраняются. */
export function ConnectionBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <div
      role="status"
      className="flex items-center justify-center gap-2 bg-signal px-4 py-2 text-center text-[13px] font-medium text-[#3d2d00]"
    >
      <WifiOff size={15} aria-hidden className="shrink-0" />
      Нет подключения к интернету. Изменения не сохранятся, пока связь не вернётся.
    </div>
  );
}
