import Link from "next/link";

/** Знак: три колонки разной высоты и сигнальная точка над средней. */
export function Logo({ className = "" }: { className?: string }) {
  return (
    <Link href="/" className={`inline-flex items-center gap-2 rounded ${className}`} aria-label="Flowboard — на главную">
      <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden>
        <rect x="2" y="7" width="6" height="17" rx="1.5" fill="currentColor" opacity="0.35" />
        <rect x="10" y="11" width="6" height="13" rx="1.5" fill="currentColor" />
        <rect x="18" y="4" width="6" height="20" rx="1.5" fill="currentColor" opacity="0.6" />
        <circle cx="13" cy="5" r="3" fill="var(--signal)" />
      </svg>
      <span className="font-display text-[17px] font-medium tracking-tight">Flowboard</span>
    </Link>
  );
}
