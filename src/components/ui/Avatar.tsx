import clsx from "clsx";

const TONES = ["bg-[#2d55e0]", "bg-[#7a45d6]", "bg-[#2f8f5b]", "bg-[#c2410c]", "bg-[#0e7490]", "bg-[#be185d]"];

function tone(seed: string) {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TONES[h % TONES.length];
}

export function initials(name: string) {
  // Только слова, начинающиеся с буквы или цифры: «Nikita (вы)» → «N», а не «N(».
  const parts = name.trim().split(/\s+/).filter((w) => /^[\p{L}\p{N}]/u.test(w));
  return ((parts[0]?.[0] ?? "?") + (parts[1]?.[0] ?? "")).toUpperCase();
}

interface AvatarProps {
  id: string;
  name: string;
  /** Подсказка при наведении, если должна отличаться от имени. */
  label?: string;
  size?: number;
  ring?: boolean;
}

export function Avatar({ id, name, label, size = 28, ring }: AvatarProps) {
  return (
    <span
      title={label ?? name}
      className={clsx(
        "inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white select-none",
        tone(id),
        ring && "ring-2 ring-wall",
      )}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.4) }}
    >
      {initials(name)}
    </span>
  );
}
