import { describe, expect, it } from "vitest";
import { initials } from "../Avatar";

describe("initials", () => {
  it("берёт первые буквы первых двух слов", () => {
    expect(initials("Анна Петрова")).toBe("АП");
    expect(initials("nikita")).toBe("N");
  });

  it("пропускает слова не с буквы, вроде «(вы)»", () => {
    expect(initials("Nikita (вы)")).toBe("N");
  });

  it("для пустого имени показывает «?»", () => {
    expect(initials("   ")).toBe("?");
  });
});
