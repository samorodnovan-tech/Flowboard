import { AppHeader } from "@/components/AppHeader";
import { SyncErrorToast } from "@/components/SyncErrorToast";

export default function BoardsLayout({ children }: LayoutProps<"/boards">) {
  return (
    <div className="flex h-dvh flex-col">
      <AppHeader />
      {children}
      <SyncErrorToast />
    </div>
  );
}
