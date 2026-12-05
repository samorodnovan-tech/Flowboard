import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServer } from "@/lib/supabase/server";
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
      <div className="ml-auto">
        <Suspense fallback={<span className="block h-5 w-32 animate-pulse rounded bg-wall-deep" />}>
          <UserMenu />
        </Suspense>
      </div>
    </header>
  );
}

async function UserMenu() {
  // Пользователь свой у каждого запроса — не попадаем в статическую оболочку страницы.
  await io();
  if (!isSupabaseConfigured) return null;
  const supabase = await createSupabaseServer();
  const { data } = await supabase.auth.getUser();
  const user = data.user;

  if (!user) {
    return (
      <Link href="/login" className="rounded-md px-3 py-1.5 text-[14px] font-medium text-cobalt hover:bg-cobalt/10">
        Войти
      </Link>
    );
  }

  const name = (user.user_metadata?.full_name as string | undefined)?.trim() || user.email;

  return (
    <form action="/auth/signout" method="post" className="flex items-center gap-3 text-[14px]">
      <span className="hidden max-w-48 truncate text-ink-soft sm:inline" title={user.email}>
        {name}
      </span>
      <button type="submit" className="rounded-md px-2 py-1 text-ink-soft hover:bg-ink/5 hover:text-ink">
        Выйти
      </button>
    </form>
  );
}
