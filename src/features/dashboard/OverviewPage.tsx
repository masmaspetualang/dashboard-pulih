import { lazy, Suspense } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import {
  FiBookOpen,
  FiChevronRight,
  FiClipboard,
  FiHeart,
  FiUsers,
} from "react-icons/fi";
import { supabase } from "../../lib/supabase";
import type { Profile } from "../../types/models";
const GrowthChart = lazy(() => import("./GrowthChart"));
export function Overview() {
  const navigate = useNavigate();
  const growth = useQuery({
    queryKey: ["overview-growth"],
    enabled: !!supabase,
    queryFn: async () => {
      const days = Array.from({ length: 7 }, (_, i) => {
        const date = new Date();
        date.setDate(date.getDate() - (6 - i));
        return date;
      });
      const start = new Date(
        days[0].getFullYear(),
        days[0].getMonth(),
        days[0].getDate(),
      ).toISOString();
      const { data, error } = await supabase!
        .from("profiles")
        .select("created_at")
        .gte("created_at", start);
      if (error) throw error;
      return days.map((date) => {
        const key = date.toLocaleDateString("en-CA");
        return {
          day: new Intl.DateTimeFormat("id-ID", { weekday: "short" }).format(
            date,
          ),
          total: (data ?? []).filter(
            (row) =>
              new Date(row.created_at).toLocaleDateString("en-CA") === key,
          ).length,
        };
      });
    },
  });
  const { data: stats, isLoading } = useQuery({
    queryKey: ["overview-stats"],
    enabled: !!supabase,
    queryFn: async () => {
      const [users, patients, articles, published, medicines] =
        await Promise.all([
          supabase!
            .from("profiles")
            .select("id", { count: "exact", head: true }),
          supabase!
            .from("profiles")
            .select("id", { count: "exact", head: true })
            .eq("role", "patient"),
          supabase!
            .from("education_articles")
            .select("id", { count: "exact", head: true }),
          supabase!
            .from("education_articles")
            .select("id", { count: "exact", head: true })
            .eq("is_published", true),
          supabase!
            .from("medications")
            .select("id", { count: "exact", head: true }),
        ]);
      for (const result of [users, patients, articles, published, medicines])
        if (result.error) throw result.error;
      return {
        users: users.count ?? 0,
        articles: articles.count ?? 0,
        published: published.count ?? 0,
        medicines: medicines.count ?? 0,
        patients: patients.count ?? 0,
      };
    },
  });
  const quizCount = useQuery({
    queryKey: ["overview-quiz-count"],
    enabled: !!supabase,
    queryFn: async () => {
      const { count, error } = await supabase!
        .from("quizzes")
        .select("id", { count: "exact", head: true });
      if (error) throw error;
      return count ?? 0;
    },
  });
  const { data: latest } = useQuery({
    queryKey: ["recent-profiles"],
    enabled: !!supabase,
    queryFn: async () => {
      const { data, error } = await supabase!
        .from("profiles")
        .select("id,full_name,email,role,created_at")
        .order("created_at", { ascending: false })
        .limit(5);
      if (error) throw error;
      return data as Profile[];
    },
  });
  return (
    <main className="page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">RINGKASAN WORKSPACE</div>
          <h1>Overview</h1>
          <p>Pantau aktivitas dan data layanan Pulih hari ini.</p>
        </div>
        <button
          className="secondary"
          onClick={() => void navigate({ to: "/users" })}
        >
          <FiUsers /> Kelola pengguna
        </button>
      </div>
      <div className="stats-grid">
        {[
          {
            label: "Total pengguna",
            value: stats?.users,
            note: `${stats?.patients ?? 0} pasien terdaftar`,
            icon: FiUsers,
            tint: "blue",
          },
          {
            label: "Konten edukasi",
            value: stats?.articles,
            note: `${stats?.published ?? 0} sudah dipublikasi`,
            icon: FiBookOpen,
            tint: "violet",
          },
          {
            label: "Data obat pasien",
            value: stats?.medicines,
            note: "Resep tercatat",
            icon: FiHeart,
            tint: "green",
          },
          {
            label: "Konten kuis",
            value: quizCount.data,
            note: quizCount.isError
              ? "Jalankan migration kuis"
              : "Kuis tersimpan",
            icon: FiClipboard,
            tint: "amber",
          },
        ].map((stat, i) => (
          <section className="stat-card" key={stat.label}>
            <div className={`stat-icon ${stat.tint}`}>
              <stat.icon />
            </div>
            <span className="stat-label">{stat.label}</span>
            <strong className="stat-value">
              {isLoading ? "···" : stat.value}
            </strong>
            <small>{stat.note}</small>
            <span className="stat-index">0{i + 1}</span>
          </section>
        ))}
      </div>
      <div className="content-grid">
        <section className="panel growth-panel">
          <div className="panel-heading">
            <div>
              <h2>Aktivitas pengguna</h2>
              <p>Pendaftaran baru selama 7 hari terakhir</p>
            </div>
            <span className="chart-period">7 hari terakhir</span>
          </div>
          <div className="chart-summary">
            <strong>{stats?.users ?? "—"}</strong>
            <span>Total akun</span>
          </div>
          <div className="chart-live">
            {growth.isLoading ? (
              <div className="empty-state">Memuat statistik…</div>
            ) : (
              <Suspense
                fallback={<div className="empty-state">Memuat grafik…</div>}
              >
                <GrowthChart data={growth.data ?? []} />
              </Suspense>
            )}
          </div>
        </section>
        <section className="panel activity-panel">
          <div className="panel-heading">
            <div>
              <h2>Pengguna terbaru</h2>
              <p>Aktivitas pendaftaran terakhir</p>
            </div>
            <button
              className="text-button"
              onClick={() => void navigate({ to: "/users" })}
            >
              Lihat semua <FiChevronRight />
            </button>
          </div>
          <div className="activity-list">
            {latest?.map((person, i) => (
              <div className="activity-row" key={person.id}>
                <div className={`avatar avatar-${i % 4}`}>
                  {person.full_name.slice(0, 1).toUpperCase()}
                </div>
                <div className="activity-person">
                  <strong>{person.full_name}</strong>
                  <small>{person.email}</small>
                </div>
                <span className={`role-pill ${person.role}`}>
                  {person.role === "superadmin"
                    ? "Superadmin"
                    : person.role === "admin"
                      ? "Admin"
                      : "Pasien"}
                </span>
              </div>
            ))}
            {!latest?.length && (
              <div className="empty-state">
                {isLoading ? "Memuat data…" : "Belum ada aktivitas terbaru."}
              </div>
            )}
          </div>
          <button
            className="activity-footer"
            onClick={() => void navigate({ to: "/users" })}
          >
            Buka manajemen pengguna <FiChevronRight />
          </button>
        </section>
      </div>
    </main>
  );
}
