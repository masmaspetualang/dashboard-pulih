# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `tsrs` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.

# Pulih Admin Dashboard

Dashboard admin React + Vite yang memakai project Supabase milik aplikasi Pulih.

## Menjalankan

File `.env` yang ada memakai `EXPO_PUBLIC_SUPABASE_URL` dan `EXPO_PUBLIC_SUPABASE_ANON_KEY`; Vite dikonfigurasi untuk membaca nama tersebut. Environment `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` juga didukung. Gunakan hanya anon/publishable key di browser, jangan pernah menaruh `service_role` key di frontend.

```sh
npm install
npm run dev
```

`npm run format` merapikan format file source menggunakan Prettier.

## Struktur source

- `src/app/`: konfigurasi router dan Query Client.
- `src/components/layout/`: sidebar, topbar, navigasi, brand, dan layout dashboard.
- `src/components/auth/`: gerbang autentikasi serta halaman login.
- `src/features/<halaman>/`: implementasi halaman dashboard, pengguna, edukasi, obat, dan kuis.
- `src/services/`: akses layanan Supabase terpisah dari komponen, termasuk unggahan video.
- `src/lib/`: client Supabase dan utilitas SweetAlert.
- `src/theme.css`: token warna terang/gelap dan aturan kontras.

## Database

Dashboard membaca tabel `profiles`, `education_articles`, dan `medications` dari skema Pulih. Terapkan migration secara berurutan sebelum menggunakan editor:

- `202612040001_admin_profile_editing.sql`: memberi admin akses mengubah kolom profil dengan trigger database yang melindungi perubahan role. Role tetap dapat diubah oleh superadmin.
- `202612040002_quiz_management.sql`: membuat `quizzes`, `quiz_questions`, dan `quiz_answer_keys`. Kunci jawaban disimpan terpisah dan hanya dapat dibaca admin/superadmin; aplikasi pasien hanya dapat membaca kuis terbit dan pilihan jawabannya.
- `202612040003_medication_patient_effect.sql`: menambahkan `medications.patient_effect` dan membatasi sesi pasien agar hanya dapat mengubah kolom laporan efek pada resep miliknya.

Editor edukasi menyimpan bagian penyakit dan pencegahan sebagai JSON terstruktur pada `section_education` dan `section_prevention`. Properti `content` tetap diisi sebagai daftar teks berlabel agar pembaca pasien lama yang membaca daftar konten tetap dapat menampilkan bagian tersebut. Repository ini hanya berisi dashboard admin; source code Expo pasien tidak ada di workspace ini.

Bucket `pulih-education` harus tersedia dengan policy upload dan delete admin dari migration edukasi yang ada. Unggah video dibatasi 50 MB agar sesuai dengan batas bucket.

Jalankan migration melalui Supabase CLI atau SQL Editor pada project Supabase yang sama dengan aplikasi Expo. Migration tidak dijalankan otomatis oleh dashboard.

## Catatan operasional

- Akun masuk menggunakan Supabase Auth; akses UI diperiksa dari `profiles.role`, sementara RLS tetap menjadi batas keamanan sebenarnya.
- Pembuatan akun Auth tidak dilakukan dari browser karena Supabase Admin API memerlukan secret server. Akun baru tetap dibuat melalui alur pendaftaran Pulih yang ada atau proses administrasi server-side.
- QR referensi artikel membuka `source_url`. Pratinjau QR saat ini memakai layanan QR eksternal; pertimbangkan generator QR lokal sebelum memakai URL referensi yang tidak boleh dibagikan ke layanan pihak ketiga.
- Ambang nilai 40–70 belum memiliki kategori dalam spesifikasi. UI hanya menampilkan ambang yang disebutkan dan tidak menetapkan kategori sendiri.

### Kolom artikel edukasi setelah cleanup

Migration `202612040004_education_column_cleanup.sql` mencadangkan data kolom lama ke tabel arsip privat `education_article_legacy_archive`, kemudian menghapus kolom yang tidak dipakai editor dashboard. Arsip tidak dapat dibaca oleh role `anon`/`authenticated`.

| Kolom                      | Isi yang ditampilkan                                                             | Catatan                                    |
| -------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------ |
| `id`                       | Identitas artikel                                                                | UUID, primary key                          |
| `author_id`                | Admin pembuat                                                                    | FK profil/Auth, diisi saat insert          |
| `title`                    | Judul edukasi                                                                    | Wajib                                      |
| `disease_name`             | Nama penyakit terkait                                                            | Wajib                                      |
| `category`                 | Kategori konten                                                                  | Wajib                                      |
| `summary`                  | Ringkasan artikel                                                                | Opsional                                   |
| `read_time_minutes`        | Estimasi waktu baca                                                              | Menit                                      |
| `is_published`             | Status draft/terbit                                                              | Boolean                                    |
| `source_name`              | Nama jurnal/sumber                                                               | Opsional                                   |
| `source_url`               | URL jurnal; sumber QR                                                            | Opsional                                   |
| `video_url`                | Video edukasi pasien                                                             | URL Supabase Storage                       |
| `section_education`        | Bagian 1: pengertian, penyebab, faktor risiko, gejala utama/lanjutan, komplikasi | JSON terstruktur; daftar disimpan per poin |
| `section_prevention`       | Bagian 2: pola hidup, anjuran/batasan makan, aktivitas fisik, pemeriksaan rutin  | JSON terstruktur; daftar disimpan per poin |
| `created_at`, `updated_at` | Waktu pembuatan/perubahan                                                        | Audit waktu                                |

Kolom yang dihapus dan diarsipkan: `reviewed_by`, `video_thumbnail_url`, `video_duration_seconds`, `section_classification`, `section_pharmacotherapy`. Isi lama tidak hilang karena dicadangkan. Sebelum menerapkan migration ke project Supabase live, pastikan aplikasi Expo versi aktif tidak lagi memilih kolom-kolom tersebut: repository Expo tidak tersedia di workspace ini. Jika aplikasi pasien masih memilihnya, rilis perubahan pasien terlebih dahulu atau tunda migration.

### Rencana implementasi kuis dan hasil pasien

1. Admin/superadmin membuat kuis, pertanyaan, empat opsi A-D, lalu menetapkan kunci. `quizzes` menyimpan judul/deskripsi/status; `quiz_questions` menyimpan teks, opsi JSON, urutan; `quiz_answer_keys` menyimpan kunci privat.
2. Terapkan migration `202612040005_quiz_attempt_results.sql`, `202612040006_fix_quiz_attempt_submit_jsonb_length.sql`, lalu migration kuis di `obatreeminder/supabase/migrations/202612050001_fix_quiz_answer_comparison.sql` sampai `202612050005_profile_avatar_and_quiz_score_categories.sql` secara berurutan. Migration 006 memperbaiki validasi jawaban; 001 menormalkan perbandingan opsi; 003 menyediakan ulasan jawaban dengan snapshot kunci per percobaan; 004 memberi RPC aman untuk hapus semua hasil dan menautkan profil ke akun Auth yang belum memiliki baris profil; 005 mengizinkan upload foto oleh admin dan mengategorikan ulang nilai lama. Kategori baru: `<40` Kurang baik, `40–70` Cukup baik, `>70–<80` Baik, dan `>=80` Sangat baik.

Superadmin dapat mengedit kolom profil yang tersimpan di tabel `profiles` (ID dan waktu sistem tetap dikelola database). Tombol **Tambah profil** menautkan akun Supabase Auth yang sudah ada dan belum memiliki baris `profiles`; pembuatan akun Auth baru tetap harus dilakukan melalui alur pendaftaran atau proses server-side.
3. Aplikasi pasien mengambil soal dan mengirim jawaban melalui RPC `submit_quiz_attempt(p_quiz_id, p_answers)`, dengan `p_answers` berbentuk JSON object `{ "<question-uuid>": "A" }`. RPC menghitung skor di Postgres dan hanya mengembalikan hasil pasien itu; kunci jawaban tidak dikirim ke klien pasien.
4. Admin membuka tab **Hasil pasien** pada halaman Kuis untuk melihat setiap percobaan, nama/email pasien, kuis, skor, jumlah benar, kategori, dan waktu. Halaman menampilkan 20 hasil terbaru.

Kategori mengikuti spesifikasi: `<40` Kurang baik; `>70` dan `<80` Baik; `>=80` Sangat baik. Nilai 40�70 dan tepat 70 atau 80 sesuai aturan pertidaksamaan di atas dicatat sebagai **Belum dikategorikan** bila tidak masuk kategori lain (80 masuk Sangat baik). Dashboard hasil tidak menampilkan pilihan jawaban atau kunci.

**Urutan penerapan:** perbarui aplikasi pasien agar memakai bagian JSON edukasi dan RPC submit kuis; terapkan migration kuis hasil; terapkan migration cleanup edukasi setelah semua klien lama berhenti meminta kolom yang dihapus; lalu verifikasi percobaan pasien muncul di tab Hasil pasien. File migration disiapkan di repository, tetapi tidak dijalankan otomatis ke Supabase.
