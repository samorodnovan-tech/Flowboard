import type { LabelColor } from "./types";

/** Классы для меток: фон-плашка + насыщенная точка. */
export const LABEL_STYLES: Record<LabelColor, { chip: string; dot: string; name: string }> = {
  cobalt: { chip: "bg-[#dfe6fd] text-[#1f3fb3] dark:bg-[#22325f] dark:text-[#c5d2ff]", dot: "bg-[#2d55e0]", name: "Кобальт" },
  violet: { chip: "bg-[#ece3fb] text-[#5b2fa8] dark:bg-[#352653] dark:text-[#d9c6ff]", dot: "bg-[#7a45d6]", name: "Фиолетовый" },
  alarm: { chip: "bg-[#fbe3df] text-[#a3301f] dark:bg-[#4a1f1a] dark:text-[#ffc2b8]", dot: "bg-[#d64533]", name: "Красный" },
  signal: { chip: "bg-[#fdf1c7] text-[#7a5a00] dark:bg-[#4a3d12] dark:text-[#ffe58f]", dot: "bg-[#f4c430]", name: "Жёлтый" },
  ok: { chip: "bg-[#dcf1e4] text-[#1f6b42] dark:bg-[#1b3a29] dark:text-[#a8e6c2]", dot: "bg-[#2f8f5b]", name: "Зелёный" },
  slate: { chip: "bg-[#e3e8ee] text-[#3b4b5d] dark:bg-[#2a3644] dark:text-[#c3cfdb]", dot: "bg-[#64778b]", name: "Графит" },
};
