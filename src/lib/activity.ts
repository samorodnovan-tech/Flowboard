import { formatDue } from "./board-logic";
import type { CardActivity } from "./remote";

/** Без глагола в прошедшем времени от лица автора — так не нужно угадывать род. */
export function describeActivity({ kind, data }: Pick<CardActivity, "kind" | "data">): string {
  const q = (v: string | null | undefined) => `«${v ?? "?"}»`;
  switch (kind) {
    case "created":
      return data.column ? `Карточка создана в колонке ${q(data.column)}` : "Карточка создана";
    case "moved":
      return `Перенесена из ${q(data.from)} в ${q(data.to)}`;
    case "renamed":
      return `Переименована из ${q(data.from)} в ${q(data.to)}`;
    case "due_changed":
      if (!data.to) return "Срок снят";
      if (!data.from) return `Назначен срок: ${formatDue(data.to)}`;
      return `Срок перенесён с ${formatDue(data.from)} на ${formatDue(data.to)}`;
    case "described":
      return "Изменено описание";
    case "label_added":
      return `Добавлена метка ${q(data.label)}`;
    case "label_removed":
      return `Снята метка ${q(data.label)}`;
    case "checklist_added":
      return `Добавлен пункт ${q(data.text)}`;
    case "checklist_done":
      return `Выполнен пункт ${q(data.text)}`;
    case "checklist_undone":
      return `Пункт ${q(data.text)} снова открыт`;
    case "checklist_removed":
      return `Удалён пункт ${q(data.text)}`;
  }
}
