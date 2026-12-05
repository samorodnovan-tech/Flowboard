import type { Metadata } from "next";
import { BoardsHome } from "@/components/boards/BoardsHome";

export const metadata: Metadata = { title: "Мои доски" };

export default function BoardsPage() {
  return <BoardsHome />;
}
