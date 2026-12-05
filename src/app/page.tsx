import clsx from "clsx";
import Link from "next/link";
import { CardTile } from "@/components/board/CardTile";
import { Logo } from "@/components/ui/Logo";
import type { Card, Label } from "@/lib/types";

const labels: Label[] = [
  { id: "fe", name: "Фронтенд", color: "cobalt" },
  { id: "be", name: "Бэкенд", color: "violet" },
  { id: "bug", name: "Баг", color: "alarm" },
  { id: "ds", name: "Дизайн", color: "signal" },
];

function card(id: string, title: string, labelIds: string[], checklist: [number, number] = [0, 0]): Card {
  const [done, total] = checklist;
  return {
    id,
    columnId: "",
    title,
    description: "",
    labelIds,
    dueDate: null,
    checklist: Array.from({ length: total }, (_, i) => ({ id: `${id}-${i}`, text: "", done: i < done, position: i })),
    position: 0,
    createdAt: "",
    updatedAt: "",
  };
}

const preview = [
  {
    title: "Очередь",
    limit: null,
    cards: [card("a", "Экран онбординга: три шага вместо пяти", ["ds", "fe"]), card("b", "Push о смене статуса заказа", ["be"])],
  },
  {
    title: "В работе",
    limit: 3,
    cards: [
      card("c", "Оплата через СБП", ["be"], [2, 4]),
      card("d", "Корзина теряет товары после перезапуска", ["bug", "fe"]),
      card("e", "Тёмная тема в настройках", ["fe"]),
      card("f", "Поиск по каталогу", ["fe", "be"], [1, 2]),
    ],
  },
  {
    title: "Готово",
    limit: null,
    cards: [card("g", "Вход по номеру телефона", ["be"], [3, 3])],
  },
];

export default function Home() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center px-5">
        <Logo />
        <Link href="/boards" className="ml-auto rounded-md px-3 py-1.5 text-[14px] font-medium hover:bg-ink/5">
          Мои доски
        </Link>
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-12 px-5 py-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:py-16">
        <div>
          <h1 className="font-display text-[clamp(30px,4.6vw,52px)] leading-[1.08] font-medium tracking-tight text-balance">
            Меньше задач в&nbsp;работе&nbsp;— больше доведённых до&nbsp;конца
          </h1>
          <p className="mt-5 max-w-[34em] text-[17px] leading-relaxed text-ink-soft">
            Flowboard&nbsp;— канбан-доски для небольших команд. Задайте колонке лимит, и&nbsp;доска сама покажет, где
            работа скопилась и&nbsp;что пора закончить, прежде чем брать новое.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/boards/demo"
              className="rounded-md bg-cobalt px-5 py-2.5 text-[15px] font-medium text-on-cobalt hover:bg-cobalt-deep"
            >
              Открыть демо-доску
            </Link>
            <Link
              href="/boards"
              className="rounded-md border border-ink/20 px-5 py-2.5 text-[15px] font-medium hover:bg-ink/5"
            >
              Создать свою
            </Link>
          </div>

          <dl className="mt-12 grid max-w-lg gap-5 text-[14px] sm:grid-cols-2">
            <div>
              <dt className="font-semibold">Лимиты по колонкам</dt>
              <dd className="mt-1 text-ink-soft">Переполненная колонка загорается жёлтым.</dd>
            </div>
            <div>
              <dt className="font-semibold">Мышь, палец или клавиатура</dt>
              <dd className="mt-1 text-ink-soft">Карточки перетаскиваются любым способом, включая стрелки.</dd>
            </div>
            <div>
              <dt className="font-semibold">Сроки и чек-листы</dt>
              <dd className="mt-1 text-ink-soft">Просроченное видно сразу, прогресс&nbsp;— на карточке.</dd>
            </div>
            <div>
              <dt className="font-semibold">Работа вместе</dt>
              <dd className="mt-1 text-ink-soft">Приглашение по ссылке, роли и изменения коллег без перезагрузки.</dd>
            </div>
          </dl>
        </div>

        {/* Превью доски: колонка «В работе» намеренно перегружена, чтобы показать сигнал лимита */}
        <div
          className="-mx-5 flex gap-3 overflow-x-auto px-5 pb-2 lg:mx-0 lg:overflow-visible lg:px-0"
          aria-label="Пример доски"
          role="img"
        >
          {preview.map((col) => {
            const over = col.limit != null && col.cards.length > col.limit;
            return (
              <div key={col.title} className="flex w-[230px] shrink-0 flex-col rounded-lg bg-wall-deep/70">
                <div
                  className={clsx(
                    "flex items-center justify-between rounded-t-lg px-3 py-2 text-[14px] font-semibold",
                    over && "bg-signal text-[#3d2d00]",
                  )}
                >
                  {col.title}
                  <span className="text-[12px] tabular-nums">
                    {col.limit ? `${col.cards.length} / ${col.limit}` : col.cards.length}
                  </span>
                </div>
                <div className="flex flex-col gap-2 p-2">
                  {col.cards.map((c) => (
                    <CardTile key={c.id} card={c} labels={labels} />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </main>

      <footer className="mx-auto w-full max-w-6xl px-5 py-6 text-[13px] text-ink-faint">
        Учебный проект для портфолио. Код открыт на{" "}
        <a href="https://github.com/samorodnovan-tech/Flowboard" className="underline hover:text-ink">
          GitHub
        </a>
        .
      </footer>
    </div>
  );
}
