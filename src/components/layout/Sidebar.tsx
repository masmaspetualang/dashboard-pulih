import { Link } from "@tanstack/react-router";
import { FiMenu, FiSettings, FiX } from "react-icons/fi";
import { Brand } from "./Brand";
import { mainNavigation } from "./navigation";

type Props = {
  collapsed: boolean;
  mobileOpen: boolean;
  onToggle: () => void;
  onCloseMobile: () => void;
};

export function Sidebar({
  collapsed,
  mobileOpen,
  onToggle,
  onCloseMobile,
}: Props) {
  return (
    <>
      {mobileOpen && (
        <button
          aria-label="Tutup navigasi"
          className="mobile-scrim"
          onClick={onCloseMobile}
        />
      )}
      <aside
        className={`sidebar ${collapsed ? "sidebar-collapsed" : ""} ${mobileOpen ? "mobile-visible" : ""}`}
      >
        <div className="sidebar-head">
          <Brand />
          <button
            className="icon-button sidebar-toggle"
            aria-label={mobileOpen ? "Tutup navigasi" : collapsed ? "Buka sidebar" : "Tutup sidebar"}
            title={mobileOpen ? "Tutup navigasi" : collapsed ? "Buka sidebar" : "Tutup sidebar"}
            onClick={() => mobileOpen ? onCloseMobile() : onToggle()}
          >
            {mobileOpen || !collapsed ? <FiX /> : <FiMenu />}
          </button>
        </div>
        <div className="workspace">
          <div className="workspace-mark">P</div>
          <div className="workspace-copy">
            <strong>Pulih Care</strong>
            <small>Workspace utama</small>
          </div>
        </div>
        <span className="nav-label">MENU UTAMA</span>
        <nav aria-label="Navigasi utama">
          {mainNavigation.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              activeOptions={{ exact: item.to === "/" }}
              activeProps={{ className: "nav-link active" }}
              className="nav-link"
              title={collapsed ? item.label : undefined}
              onClick={onCloseMobile}
            >
              <item.icon />
              <span>{item.label}</span>
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          
          <button
            className="nav-link settings-link"
            title={collapsed ? "Pengaturan" : undefined}
            onClick={() =>
              window.dispatchEvent(new CustomEvent("pulih:settings"))
            }
          >
            <FiSettings />
            <span>Pengaturan</span>
          </button>
        </div>
      </aside>
    </>
  );
}
