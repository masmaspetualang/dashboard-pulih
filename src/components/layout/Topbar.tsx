import {
  FiChevronDown,
  FiChevronRight,
  FiLogOut,
  FiMoon,
  FiSearch,
  FiSun,
} from "react-icons/fi";
import type { Profile } from "../../types/models";

type Props = {
  user: Pick<Profile, "full_name" | "role">;
  dark: boolean;
  onToggleTheme: () => void;
  onSignOut: () => void;
};

export function Topbar({
  user,
  dark,
  onToggleTheme,
  onSignOut,
}: Props) {
  return (
    <header className="topbar">
      <div className="top-left">
        <div className="breadcrumbs">
          <span>Workspace</span>
          <FiChevronRight />
          <strong>Pulih Care</strong>
        </div>
      </div>
      <div className="top-actions">
        <label className="global-search">
          <FiSearch />
          <input
            placeholder="Cari pengguna, edukasi…"
            aria-label="Pencarian global"
          />
        </label>
        <button
          className="icon-button theme-button"
          aria-label={`Gunakan tema ${dark ? "terang" : "gelap"}`}
          title={`Tema ${dark ? "terang" : "gelap"}`}
          onClick={onToggleTheme}
        >
          {dark ? <FiSun /> : <FiMoon />}
        </button>
        <div className="top-divider" />
        <button className="account" type="button">
          <div className="avatar">
            {user.full_name.slice(0, 1).toUpperCase()}
          </div>
          <span>
            <strong>{user.full_name}</strong>
            <small>
              {user.role === "superadmin" ? "Superadmin" : "Administrator"}
            </small>
          </span>
          <FiChevronDown />
        </button>
        <button
          className="icon-button logout"
          aria-label="Keluar"
          title="Keluar"
          onClick={onSignOut}
        >
          <FiLogOut />
        </button>
      </div>
    </header>
  );
}
