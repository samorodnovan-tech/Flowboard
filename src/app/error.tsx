"use client";

import Link from "next/link";
import { useEffect } from "react";
import { primaryAction, secondaryAction, StatusPage } from "@/components/StatusPage";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error("[flowboard] page error", error);
  }, [error]);

  return (
    <StatusPage
      title="Страница не открылась"
      text="Произошла ошибка при показе этой страницы. Ваши доски в порядке: попробуйте открыть её ещё раз."
    >
      <button type="button" onClick={() => retry()} className={primaryAction}>
        Попробовать ещё раз
      </button>
      <Link href="/boards" className={secondaryAction}>
        Мои доски
      </Link>
    </StatusPage>
  );
}
