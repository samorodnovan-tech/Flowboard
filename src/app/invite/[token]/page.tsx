import type { Metadata } from "next";
import { Suspense } from "react";
import { InviteView } from "@/components/invite/InviteView";
import { Logo } from "@/components/ui/Logo";

export const metadata: Metadata = { title: "Приглашение" };

export default function InvitePage({ params }: PageProps<"/invite/[token]">) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-5 py-10">
      <Logo className="mb-8" />
      <Suspense>
        <InviteFromParams params={params} />
      </Suspense>
    </main>
  );
}

async function InviteFromParams({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <InviteView token={token} />;
}
