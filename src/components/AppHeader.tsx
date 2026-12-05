import Link from "next/link";
import { Logo } from "./ui/Logo";

export function AppHeader() {
  return (
    <header className="flex h-14 shrink-0 items-center gap-6 border-b border-ink/10 px-4 sm:px-6">
      <Logo />
      <nav aria-label="Основная навигация" className="text-[14px]">
        <Link href="/boards" className="rounded px-2 py-1 text-ink-soft hover:text-ink">
          Мои доски
        </Link>
      </nav>
      <p className="ml-auto hidden text-[13px] text-ink-faint sm:block">Данные хранятся в этом браузере</p>
    </header>
  );
}
