import type { Metadata } from "next";
import Link from "next/link";
import { primaryAction, secondaryAction, StatusPage } from "@/components/StatusPage";

export const metadata: Metadata = { title: "Страница не найдена" };

export default function NotFound() {
  return (
    <StatusPage
      code="404"
      title="Такой страницы нет"
      text="Возможно, ссылка устарела или в ней опечатка. Доски открываются из списка «Мои доски»."
    >
      <Link href="/boards" className={primaryAction}>
        Мои доски
      </Link>
      <Link href="/" className={secondaryAction}>
        На главную
      </Link>
    </StatusPage>
  );
}
