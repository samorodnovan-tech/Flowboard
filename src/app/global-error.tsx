"use client";

import "./globals.css";

/** Ошибка в корневом макете: свой документ, без шрифтов и шапки приложения. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="ru">
      <body className="flex min-h-dvh items-center justify-center bg-wall p-6 text-ink">
        <title>Ошибка · Flowboard</title>
        <main className="flex max-w-md flex-col gap-4">
          <h1 className="text-[24px] font-semibold">Flowboard не загрузился</h1>
          <p className="text-ink-soft">Что-то пошло не так при открытии приложения. Обновите страницу.</p>
          <button
            type="button"
            onClick={() => retry()}
            className="w-fit rounded-md bg-cobalt px-4 py-2 font-medium text-on-cobalt"
          >
            Обновить
          </button>
        </main>
      </body>
    </html>
  );
}
