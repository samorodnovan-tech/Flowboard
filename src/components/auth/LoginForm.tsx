"use client";

import clsx from "clsx";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/env";

type Mode = "signin" | "signup";

/** Переводит частые ошибки Supabase Auth в понятный текст. */
function explain(message: string) {
  const m = message.toLowerCase();
  if (m.includes("invalid login credentials")) return "Неверная почта или пароль.";
  if (m.includes("email not confirmed")) return "Почта не подтверждена. Откройте письмо от Flowboard и перейдите по ссылке.";
  if (m.includes("already registered")) return "Такая почта уже зарегистрирована. Войдите с ней.";
  if (m.includes("password should be")) return "Пароль слишком короткий: нужно не меньше 6 символов.";
  if (m.includes("rate limit")) return "Слишком много попыток. Подождите минуту и попробуйте снова.";
  return message;
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next")?.startsWith("/") ? params.get("next")! : "/boards";
  const [mode, setMode] = useState<Mode>(params.get("mode") === "signup" ? "signup" : "signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(params.get("error"));
  const [notice, setNotice] = useState<string | null>(null);

  if (!isSupabaseConfigured) {
    return (
      <div className="w-full max-w-sm rounded-xl bg-paper p-6 shadow-card">
        <h1 className="font-display text-[20px] font-medium">Вход пока не настроен</h1>
        <p className="mt-2 text-[14px] text-ink-soft">
          Заполните ключи Supabase в файле <code>.env.local</code> и перезапустите сервер. А пока можно открыть
          демо-доску.
        </p>
        <Link href="/boards/demo" className="mt-4 inline-block font-medium text-cobalt">
          Открыть демо-доску
        </Link>
      </div>
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    const supabase = getSupabase();

    if (mode === "signin") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      setBusy(false);
      if (error) return setError(explain(error.message));
      router.replace(next);
      router.refresh();
      return;
    }

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: name.trim() },
        emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
      },
    });
    setBusy(false);
    if (error) return setError(explain(error.message));
    if (data.session) {
      router.replace(next);
      router.refresh();
    } else {
      setNotice(`Отправили письмо на ${email}. Перейдите по ссылке в нём, чтобы завершить регистрацию.`);
    }
  }

  return (
    <div className="w-full max-w-sm">
      <div className="grid grid-cols-2 rounded-lg bg-wall-deep p-1 text-[14px]" role="tablist">
        {(["signin", "signup"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => {
              setMode(m);
              setError(null);
              setNotice(null);
            }}
            className={clsx(
              "rounded-md py-1.5 font-medium transition-colors",
              mode === m ? "bg-paper shadow-card" : "text-ink-soft hover:text-ink",
            )}
          >
            {m === "signin" ? "Вход" : "Регистрация"}
          </button>
        ))}
      </div>

      <form onSubmit={submit} className="mt-4 flex flex-col gap-3 rounded-xl bg-paper p-6 shadow-card">
        <h1 className="font-display text-[20px] font-medium">
          {mode === "signin" ? "Войдите в Flowboard" : "Создайте аккаунт"}
        </h1>

        {mode === "signup" && (
          <label className="flex flex-col gap-1 text-[13px] font-medium">
            Имя
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
              maxLength={60}
              placeholder="Как вас показывать участникам доски"
              className="rounded-md border border-ink/15 bg-wall px-3 py-2 text-[15px] font-normal placeholder:text-ink-faint"
            />
          </label>
        )}

        <label className="flex flex-col gap-1 text-[13px] font-medium">
          Почта
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            className="rounded-md border border-ink/15 bg-wall px-3 py-2 text-[15px] font-normal"
          />
        </label>

        <label className="flex flex-col gap-1 text-[13px] font-medium">
          Пароль
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === "signin" ? "current-password" : "new-password"}
            className="rounded-md border border-ink/15 bg-wall px-3 py-2 text-[15px] font-normal"
          />
          {mode === "signup" && <span className="font-normal text-ink-faint">Не меньше 6 символов</span>}
        </label>

        {error && (
          <p role="alert" className="rounded-md bg-alarm-soft px-3 py-2 text-[14px]">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="rounded-md bg-signal-soft px-3 py-2 text-[14px]">
            {notice}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="mt-1 rounded-md bg-cobalt py-2.5 text-[15px] font-medium text-on-cobalt hover:bg-cobalt-deep disabled:opacity-60"
        >
          {busy ? "Секунду…" : mode === "signin" ? "Войти" : "Зарегистрироваться"}
        </button>
      </form>

      <p className="mt-4 text-center text-[14px] text-ink-soft">
        Хотите сначала посмотреть?{" "}
        <Link href="/boards/demo" className="font-medium text-cobalt">
          Открыть демо-доску
        </Link>
      </p>
    </div>
  );
}
