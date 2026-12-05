import { expect, type Page, test } from "@playwright/test";

const column = (page: Page, title: string) => page.getByRole("region", { name: title, exact: true });
const cardButton = (page: Page, title: string) =>
  page.getByRole("button", { name: new RegExp(`^${title}\\. Enter`) });

test.beforeEach(async ({ page }) => {
  // Каждый тест — с чистой демо-доской.
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
});

test("с главной открывается демо-доска", async ({ page }) => {
  await page.getByRole("link", { name: "Открыть демо-доску" }).click();
  await expect(page).toHaveURL(/\/boards\/demo$/);
  await expect(page.getByRole("heading", { name: "Запуск мобильного приложения" })).toBeVisible();
  await expect(column(page, "Очередь")).toBeVisible();
});

test("колонка на пределе WIP-лимита показывает счётчик", async ({ page }) => {
  await page.goto("/boards/demo");
  await expect(column(page, "В работе").getByText("3 / 3")).toBeVisible();
});

test("новая карточка сохраняется после перезагрузки", async ({ page }) => {
  await page.goto("/boards/demo");
  const queue = column(page, "Очередь");
  await queue.getByRole("button", { name: "Добавить карточку" }).click();
  await queue.getByLabel("Название новой карточки").fill("Проверить e2e");
  await queue.getByLabel("Название новой карточки").press("Enter");
  await expect(cardButton(page, "Проверить e2e")).toBeVisible();

  await page.reload();
  await expect(cardButton(page, "Проверить e2e")).toBeVisible();
});

test("в окне карточки можно отметить пункт чек-листа", async ({ page }) => {
  await page.goto("/boards/demo");
  await cardButton(page, "Оплата через СБП").click();

  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(page).toHaveURL(/\?card=/);
  await expect(dialog.getByText("2 из 4")).toBeVisible();

  await dialog.getByRole("checkbox", { name: "Обработка webhook" }).check();
  await expect(dialog.getByText("3 из 4")).toBeVisible();

  await dialog.getByRole("button", { name: "Готово" }).click();
  await expect(dialog).toBeHidden();
  await expect(cardButton(page, "Оплата через СБП")).toContainText("3/4");
});

test("поиск без результатов подсказывает сбросить фильтр", async ({ page }) => {
  await page.goto("/boards/demo");
  await page.getByPlaceholder("Найти карточку").fill("жираф");
  await expect(page.getByText("Ни одна карточка не подходит под фильтр.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Сбросить фильтр" }).click();
  await expect(cardButton(page, "Оплата через СБП")).toBeVisible();
});

test("карточку можно перенести с клавиатуры", async ({ page, isMobile }) => {
  test.skip(isMobile, "на телефоне перетаскивают пальцем");
  await page.goto("/boards/demo");
  const card = cardButton(page, "Тёмная тема для настроек профиля");
  await card.focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Space");
  await expect(column(page, "В работе").getByText("Тёмная тема для настроек профиля")).toBeVisible();
  await expect(column(page, "В работе").getByText("4 / 3")).toBeVisible();
});

test("несуществующая страница отдаёт 404", async ({ page }) => {
  const response = await page.goto("/takoy-stranicy-net");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Такой страницы нет" })).toBeVisible();
});
