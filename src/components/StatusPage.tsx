import { Logo } from "./ui/Logo";

/** Отдельный экран для 404 и ошибок: логотип, короткое объяснение и что делать дальше. */
export function StatusPage({ code, title, text, children }: {
  code?: string;
  title: string;
  text: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-wall text-ink">
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center px-5">
        <Logo />
      </header>
      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-4 px-5 pb-24">
        {code && (
          <p className="font-display text-[64px] leading-none font-medium text-ink/15 tabular-nums" aria-hidden>
            {code}
          </p>
        )}
        <h1 className="font-display text-[26px] leading-tight font-medium">{title}</h1>
        <p className="text-[16px] leading-relaxed text-ink-soft">{text}</p>
        <div className="mt-2 flex flex-wrap gap-3">{children}</div>
      </main>
    </div>
  );
}

export const primaryAction =
  "rounded-md bg-cobalt px-4 py-2 text-[15px] font-medium text-on-cobalt hover:bg-cobalt-deep";
export const secondaryAction = "rounded-md border border-ink/15 px-4 py-2 text-[15px] font-medium hover:border-ink/30";
