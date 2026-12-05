import { Suspense } from "react";
import { BoardView } from "@/components/board/BoardView";

export default function BoardPage({ params }: PageProps<"/boards/[boardId]">) {
  return (
    <Suspense>
      <BoardFromParams params={params} />
    </Suspense>
  );
}

async function BoardFromParams({ params }: { params: Promise<{ boardId: string }> }) {
  const { boardId } = await params;
  return <BoardView boardId={boardId} />;
}
