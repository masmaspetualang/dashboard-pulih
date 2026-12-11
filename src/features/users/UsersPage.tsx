import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  FiChevronLeft,
  FiChevronRight,
  FiMoreHorizontal,
  FiPlus,
  FiSearch,
  FiShield,
  FiX,
} from "react-icons/fi";
import { alerts } from "../../lib/alerts";
import { supabase } from "../../lib/supabase";
import type { Profile, Role } from "../../types/models";
import { SweetAlert, openForm } from "../../lib/sweetAlert";
export function UsersPage() {
  const { data: currentUser } = useQuery({
    queryKey: ["active-user"],
    enabled: !!supabase,
    queryFn: async () => {
      const { data: session } = await supabase!.auth.getSession();
      const { data, error } = await supabase!
        .from("profiles")
        .select("role")
        .eq("id", session.session!.user.id)
        .single();
      if (error) throw error;
      return { id: session.session!.user.id, role: data.role as Role };
    },
  });
  const user = currentUser ?? { role: "admin" as Role };
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [role, setRole] = useState("all");
  const [page, setPage] = useState(0);
  const [menuId, setMenuId] = useState<string | null>(null);
  const queryClient = useQueryClient();
  useEffect(() => {
    const timer = window.setTimeout(
      () => setDebouncedSearch(search.trim()),
      250,
    );
    return () => window.clearTimeout(timer);
  }, [search]);
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["users", page, role, debouncedSearch],
    enabled: !!supabase,
    queryFn: async () => {
      let q = supabase!
        .from("profiles")
        .select("*", {
          count: "exact",
        })
        .order("created_at", { ascending: false })
        .range(page * 10, page * 10 + 9);
      if (role !== "all") q = q.eq("role", role);
      if (debouncedSearch)
        q = q.or(
          `full_name.ilike.%${debouncedSearch}%,email.ilike.%${debouncedSearch}%`,
        );
      const { data, error, count } = await q;
      if (error) throw error;
      return { rows: data as Profile[], count: count ?? 0 };
    },
  });
  const updateUser = useMutation({
    mutationFn: async ({ profile, avatarFile }: { profile: Profile; avatarFile: File | null }) => {
      let avatarUrl = profile.avatar_url ?? null;
      if (avatarFile) {
        const extension = avatarFile.type === "image/png" ? "png" : avatarFile.type === "image/webp" ? "webp" : "jpg";
        const path = `${profile.id}/${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await supabase!.storage
          .from("pulih-avatars")
          .upload(path, avatarFile, { contentType: avatarFile.type, upsert: false });
        if (uploadError) throw uploadError;
        avatarUrl = supabase!.storage.from("pulih-avatars").getPublicUrl(path).data.publicUrl;
      }
      const changes = Object.fromEntries(
        Object.entries(profile).filter(([key]) =>
          !["id", "created_at", "updated_at"].includes(key) &&
          key !== "avatar_url" && (canEditRole || key !== "role"),
        ),
      );
      if (avatarFile) changes.avatar_url = avatarUrl;
      const { error } = await supabase!
        .from("profiles")
        .update(changes)
        .eq("id", profile.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      SweetAlert.close();
      void alerts.success("Profil pengguna berhasil diperbarui.");
      await queryClient.invalidateQueries({ queryKey: ["users"] });
      await queryClient.invalidateQueries({ queryKey: ["active-user"] });
    },
    onError: (e: Error) => void alerts.error(e.message),
  });
  const createProfile = useMutation({
    mutationFn: async (profile: { email: string; full_name: string; role: Role }) => {
      const { error } = await supabase!.rpc("admin_create_profile", {
        p_email: profile.email,
        p_full_name: profile.full_name,
        p_role: profile.role,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      SweetAlert.close();
      void alerts.success("Profil berhasil ditambahkan.");
      setPage(0);
      await queryClient.invalidateQueries({ queryKey: ["users"] });
    },
    onError: (e: Error) => void alerts.error(e.message),
  });
  const canEditRole = user.role === "superadmin";
  return (
    <main className="page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">MANAJEMEN</div>
          <h1>Pengguna</h1>
          <p>Kelola profil dan akses pengguna aplikasi Pulih.</p>
        </div>
        {canEditRole ? (
          <button
            className="primary"
            onClick={() =>
              void openForm(
                "Tambah profil",
                <CreateProfileDialog
                  onClose={() => SweetAlert.close()}
                  onSave={(value) => createProfile.mutate(value)}
                  saving={createProfile.isPending}
                />,
              )
            }
          >
            <FiPlus /> Tambah profil
          </button>
        ) : null}
      </div>
      <div className="mini-stats">
        <div>
          <span>Total pengguna</span>
          <strong>{data?.count ?? "—"}</strong>
        </div>
        <div>
          <span>Pasien</span>
          <strong>
            {data?.rows.filter((x) => x.role === "patient").length ?? "—"}
          </strong>
        </div>
        <div>
          <span>Administrator</span>
          <strong>
            {data?.rows.filter(
              (x) => x.role === "admin" || x.role === "superadmin",
            ).length ?? "—"}
          </strong>
        </div>
        <div className="mini-note">
          <FiShield />
          <span>
            {canEditRole
              ? "Anda dapat mengelola profil dan peran"
              : "Peran hanya dapat diubah superadmin"}
          </span>
        </div>
      </div>
      <section className="panel table-panel">
        <div className="table-toolbar">
          <div>
            <h2>Semua pengguna</h2>
            <p>Data disinkronkan langsung dari Supabase.</p>
          </div>
          <div className="table-controls">
            <label className="table-search">
              <FiSearch />
              <input
                placeholder="Cari nama atau email"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(0);
                }}
              />
            </label>
            <select
              aria-label="Filter role"
              value={role}
              onChange={(e) => {
                setRole(e.target.value);
                setPage(0);
              }}
            >
              <option value="all">Semua role</option>
              <option value="patient">Pasien</option>
              <option value="admin">Admin</option>
              <option value="superadmin">Superadmin</option>
            </select>
          </div>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>PENGGUNA</th>
                <th>ROLE</th>
                <th>NO. TELEPON</th>
                <th>TERDAFTAR</th>
                <th>
                  <span className="sr-only">Aksi</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={5}>
                    <div className="table-loading">
                      <span className="spinner" />
                      Memuat daftar pengguna…
                    </div>
                  </td>
                </tr>
              ) : isError ? (
                <tr>
                  <td colSpan={5} className="table-error">
                    Gagal memuat pengguna: {(error as Error).message}
                  </td>
                </tr>
              ) : (
                data?.rows.map((person, i) => (
                  <tr key={person.id}>
                    <td>
                      <div className="table-person">
                        <div className={`avatar avatar-${i % 4}`}>
                          {person.full_name.slice(0, 1).toUpperCase()}
                        </div>
                        <span>
                          <strong>{person.full_name}</strong>
                          <small>{person.email}</small>
                        </span>
                      </div>
                    </td>
                    <td>
                      <span className={`role-pill ${person.role}`}>
                        {person.role === "superadmin"
                          ? "Superadmin"
                          : person.role === "admin"
                            ? "Admin"
                            : "Pasien"}
                      </span>
                    </td>
                    <td>
                      {person.phone || (
                        <span className="muted">Belum diisi</span>
                      )}
                    </td>
                    <td>
                      {new Intl.DateTimeFormat("id-ID", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      }).format(new Date(person.created_at))}
                    </td>
                    <td className="action-cell">
                      <button
                        className="icon-button row-action"
                        aria-label={`Aksi untuk ${person.full_name}`}
                        onClick={() =>
                          setMenuId(menuId === person.id ? null : person.id)
                        }
                      >
                        <FiMoreHorizontal />
                      </button>
                      {menuId === person.id && (
                        <div className="row-menu">
                          <button
                            onClick={() => {
                              setMenuId(null);
                              void openForm(
                                "Edit profil pengguna",
                                <EditUserDialog
                                  person={person}
                                  canEditRole={canEditRole && person.id !== currentUser?.id}
                                  onClose={() => SweetAlert.close()}
                                  onSave={(value, avatarFile) => updateUser.mutate({ profile: value, avatarFile })}
                                  saving={updateUser.isPending}
                                />,
                              );
                            }}
                          >
                            Edit profil
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
              {!isLoading && !isError && !data?.rows.length && (
                <tr>
                  <td colSpan={5} className="empty-state">
                    Tidak ada pengguna yang cocok.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="table-footer">
          <span>
            Menampilkan {data?.count ? page * 10 + 1 : 0}–
            {Math.min((page + 1) * 10, data?.count ?? 0)} dari{" "}
            {data?.count ?? 0} pengguna
          </span>
          <div>
            <button
              className="pagination-button"
              disabled={page === 0}
              onClick={() => setPage((v) => v - 1)}
            >
              <FiChevronLeft /> Sebelumnya
            </button>
            <button
              className="pagination-button"
              disabled={(page + 1) * 10 >= (data?.count ?? 0)}
              onClick={() => setPage((v) => v + 1)}
            >
              Berikutnya <FiChevronRight />
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}

function EditUserDialog({
  person,
  canEditRole,
  onClose,
  onSave,
  saving,
}: {
  person: Profile;
  canEditRole: boolean;
  onClose: () => void;
  onSave: (value: Profile, avatarFile: File | null) => void;
  saving: boolean;
}) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      Object.entries(person).map(([key, value]) => [key, value == null ? "" : String(value)]),
    ),
  );
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(person.avatar_url ?? null);
  const avatarInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!avatarFile) return;
    const objectUrl = URL.createObjectURL(avatarFile);
    setAvatarPreview(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [avatarFile]);
  const editableFields = Object.keys(person).filter(
    (key) => !["id", "created_at", "updated_at", "avatar_url"].includes(key),
  );
  const labels: Record<string, string> = {
    full_name: "Nama lengkap",
    email: "Email profil",
    phone: "Nomor telepon",
    role: "Peran akses",
    address: "Alamat",
    gender: "Jenis kelamin",
    professional_title: "Jabatan profesional",
  };
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        className="edit-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-title"
      >
        <div className="dialog-head">
          <div>
            <span className="eyebrow">PROFIL PENGGUNA</span>
            <h2 id="edit-title">Edit pengguna</h2>
          </div>
          <button className="icon-button" aria-label="Tutup" onClick={onClose}>
            <FiX />
          </button>
        </div>
        <p>Semua kolom profil dapat diedit. ID dan waktu sistem dikelola otomatis.</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const changes = Object.fromEntries(
              editableFields.map((field) => {
                const value = (values[field] ?? "").trim();
                return [field, ["full_name", "email", "role"].includes(field) ? value : value || null];
              }),
            );
            onSave({ ...person, ...changes, avatar_url: person.avatar_url } as Profile, avatarFile);
          }}
        >
          <div className="profile-avatar-editor">
            {avatarPreview ? (
              <img src={avatarPreview} alt="Pratinjau foto profil" />
            ) : (
              <div className="profile-avatar-placeholder">
                {(values.full_name || person.full_name).slice(0, 1).toUpperCase()}
              </div>
            )}
            <div>
              <strong>Foto profil</strong>
              <input
                ref={avatarInput}
                hidden
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
                    void alerts.error("Pilih foto berformat JPG, PNG, atau WebP.");
                    e.target.value = '';
                    return;
                  }
                  if (file.size > 5 * 1024 * 1024) {
                    void alerts.error("Ukuran foto maksimal 5 MB.");
                    e.target.value = "";
                    return;
                  }
                  setAvatarFile(file);
                }}
              />
              <button
                type="button"
                className="secondary"
                disabled={saving}
                onClick={() => avatarInput.current?.click()}
              >
                Pilih foto profil
              </button>
              <small>JPG, PNG, atau WebP. Maksimal 5 MB.</small>
            </div>
          </div>
          {editableFields.map((field) => (
            <label key={field}>
              {labels[field] ?? field}
              {field === "role" && canEditRole ? (
                <select
                  value={values[field] ?? "patient"}
                  onChange={(e) => setValues({ ...values, [field]: e.target.value })}
                >
                  <option value="patient">Pasien</option>
                  <option value="admin">Admin</option>
                  <option value="superadmin">Superadmin</option>
                </select>
              ) : field === "role" ? (
                <input value={values[field] ?? ""} disabled />
              ) : field === "address" ? (
                <textarea
                  rows={3}
                  value={values[field] ?? ""}
                  onChange={(e) => setValues({ ...values, [field]: e.target.value })}
                />
              ) : field === "gender" ? (
                <select
                  value={values[field] ?? ""}
                  onChange={(e) => setValues({ ...values, [field]: e.target.value })}
                >
                  <option value="">Pilih jenis kelamin</option>
                  <option value="Perempuan">Perempuan</option>
                  <option value="Laki-laki">Laki-laki</option>
                  <option value="Memilih tidak menjawab">Memilih tidak menjawab</option>
                  {values[field] && !["Perempuan", "Laki-laki", "Memilih tidak menjawab"].includes(values[field]) ? (
                    <option value={values[field]}>Nilai sebelumnya: {values[field]}</option>
                  ) : null}
                </select>
              ) : (
                <input
                  required={["full_name", "email"].includes(field)}
                  type={field === "email" ? "email" : "text"}
                  value={values[field] ?? ""}
                  onChange={(e) => setValues({ ...values, [field]: e.target.value })}
                />
              )}
              {field === "email" ? <small>Email profil tidak mengubah email login Auth.</small> : null}
            </label>
          ))}
          <div className="dialog-actions">
            <button type="button" className="secondary" onClick={onClose}>
              Batal
            </button>
            <button className="primary" disabled={saving}>
              {saving ? "Menyimpan…" : "Simpan perubahan"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function CreateProfileDialog({
  onClose,
  onSave,
  saving,
}: {
  onClose: () => void;
  onSave: (value: { email: string; full_name: string; role: Role }) => void;
  saving: boolean;
}) {
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<Role>("patient");
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <section className="edit-dialog" role="dialog" aria-modal="true" aria-labelledby="create-profile-title">
        <div className="dialog-head">
          <div>
            <span className="eyebrow">PROFIL PENGGUNA</span>
            <h2 id="create-profile-title">Tambah profil</h2>
          </div>
          <button className="icon-button" aria-label="Tutup" onClick={onClose}><FiX /></button>
        </div>
        <p>Profil ditautkan ke akun Supabase Auth yang sudah ada dengan email tersebut.</p>
        <form onSubmit={(e) => { e.preventDefault(); onSave({ email: email.trim(), full_name: fullName.trim(), role }); }}>
          <label>Nama lengkap<input required value={fullName} onChange={(e) => setFullName(e.target.value)} /></label>
          <label>Email akun Auth<input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          <label>Peran akses
            <select value={role} onChange={(e) => setRole(e.target.value as Role)}>
              <option value="patient">Pasien</option>
              <option value="admin">Admin</option>
              <option value="superadmin">Superadmin</option>
            </select>
          </label>
          <div className="dialog-actions">
            <button type="button" className="secondary" onClick={onClose}>Batal</button>
            <button className="primary" disabled={saving}>{saving ? "Menyimpan…" : "Tambah profil"}</button>
          </div>
        </form>
      </section>
    </div>
  );
}
