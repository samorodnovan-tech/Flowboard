import { describe, expect, it } from "vitest";
import { describeActivity } from "../activity";

describe("describeActivity", () => {
  it("описывает перенос и создание карточки", () => {
    expect(describeActivity({ kind: "moved", data: { from: "Очередь", to: "В работе" } })).toBe(
      "Перенесена из «Очередь» в «В работе»",
    );
    expect(describeActivity({ kind: "created", data: { column: "Очередь" } })).toBe(
      "Карточка создана в колонке «Очередь»",
    );
  });

  it("различает назначение, перенос и снятие срока", () => {
    expect(describeActivity({ kind: "due_changed", data: { from: null, to: "2026-12-24" } })).toBe(
      "Назначен срок: 24 дек",
    );
    expect(describeActivity({ kind: "due_changed", data: { from: "2026-12-20", to: "2026-12-24" } })).toBe(
      "Срок перенесён с 20 дек на 24 дек",
    );
    expect(describeActivity({ kind: "due_changed", data: { from: "2026-12-20", to: null } })).toBe("Срок снят");
  });

  it("описывает метки и чек-лист", () => {
    expect(describeActivity({ kind: "label_added", data: { label: "Баг" } })).toBe("Добавлена метка «Баг»");
    expect(describeActivity({ kind: "checklist_done", data: { text: "Макет" } })).toBe("Выполнен пункт «Макет»");
    expect(describeActivity({ kind: "checklist_undone", data: { text: "Макет" } })).toBe(
      "Пункт «Макет» снова открыт",
    );
  });
});
