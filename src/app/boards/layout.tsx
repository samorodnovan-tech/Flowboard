import { AppHeader } from "@/components/AppHeader";
import { ConnectionBanner } from "@/components/ConnectionBanner";
import { SyncErrorToast } from "@/components/SyncErrorToast";

export default function BoardsLayout({ children }: LayoutProps<"/boards">) {
  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <AppHeader />
      <ConnectionBanner />
      {children}
      <SyncErrorToast />
    </div>
  );
}
