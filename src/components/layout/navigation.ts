import {
  FiBookOpen,
  FiClipboard,
  FiGrid,
  FiHeart,
  FiUsers,
} from "react-icons/fi";

export const mainNavigation = [
  { to: "/", label: "Overview", icon: FiGrid },
  { to: "/users", label: "Pengguna", icon: FiUsers },
  { to: "/education", label: "Edukasi", icon: FiBookOpen },
  { to: "/medicines", label: "Obat & pasien", icon: FiHeart },
  { to: "/quizzes", label: "Kuis", icon: FiClipboard },
] as const;
