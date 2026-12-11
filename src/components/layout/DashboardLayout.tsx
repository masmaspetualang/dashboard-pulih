import { useState } from "react";
import type { ReactNode } from "react";
import type { Profile } from "../../types/models";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

export function DashboardLayout({
  user,
  dark,
  onToggleTheme,
  onSignOut,
  children,
}: {
  user: Pick<Profile, "full_name" | "role">;
  dark: boolean;
  onToggleTheme: () => void;
  onSignOut: () => void;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  return (
    <div className={`dashboard ${collapsed ? "is-collapsed" : ""}`}>
      <Sidebar
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onToggle={() => setCollapsed((value) => !value)}
        onCloseMobile={() => setMobileOpen(false)}
      />
      <div className="main-shell">
        <Topbar
          user={user}
          dark={dark}
          onToggleTheme={onToggleTheme}
          onSignOut={onSignOut}
        />
        <div className="route-container">{children}</div>
        <footer>
          © 2026 Pulih Care <span>•</span> Mengelola kesehatan dengan lebih baik
        </footer>
      </div>
    </div>
  );
}
