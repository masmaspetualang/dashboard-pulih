-- ==============================================================================
-- SKEMA BASIS DATA MEDIREMINDER (SUPABASE / POSTGRESQL)
-- Dikhususkan untuk Manajemen Pasien & Edukasi Penyakit Pernapasan & Paru-Paru
-- Kontrol Akses Berbasis Peran (RBAC): Pasien, Tenaga Medis (Admin), Super Admin
-- ==============================================================================

-- 1. Membuat Tipe Data Enum untuk Peran Pengguna (User Roles)
DO $$ BEGIN
  CREATE TYPE public.user_role AS ENUM ('patient', 'admin', 'superadmin');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- 2. Tabel Profil Pengguna (Terhubung langsung dengan Autentikasi Supabase)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.user_role NOT NULL DEFAULT 'patient',
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  avatar_url TEXT,
  address TEXT,
  gender TEXT,
  professional_title TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.profiles IS 'Data profil identitas dan hak akses (role) pengguna MediReminder';
COMMENT ON COLUMN public.profiles.role IS 'Peran akun: patient (pasien), admin (dokter/tenaga medis pernapasan), superadmin';

-- 3. Tabel Detail Medis Pasien (Data klinis khusus pasien pernapasan)
CREATE TABLE IF NOT EXISTS public.patient_details (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE UNIQUE,
  blood_type TEXT,
  date_of_birth DATE,
  gender TEXT,
  allergies TEXT[] DEFAULT ARRAY[]::TEXT[],
  emergency_contact JSONB DEFAULT '{"name": "", "phone": "", "relationship": ""}'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.patient_details IS 'Informasi klinis pasien mencakup golongan darah, riwayat alergi obat, dan kontak darurat';

-- 4. Tabel Resep Obat Pasien (Diinputkan oleh Dokter Spesialis Paru / Admin)
CREATE TABLE IF NOT EXISTS public.medications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  prescribed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  category TEXT DEFAULT 'Obat Pernapasan & Paru',
  dosage TEXT NOT NULL,
  concentration TEXT,
  form TEXT NOT NULL DEFAULT 'Inhaler',
  frequency TEXT NOT NULL DEFAULT '2 kali sehari',
  schedule_times TEXT[] NOT NULL DEFAULT ARRAY['08:00', '20:00']::TEXT[],
  instructions TEXT DEFAULT 'Kumur air putih sesudah pemakaian inhaler',
  patient_effect TEXT,
  start_date DATE NOT NULL DEFAULT CURRENT_DATE,
  end_date DATE,
  current_stock INTEGER NOT NULL DEFAULT 60,
  total_stock INTEGER NOT NULL DEFAULT 60,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.medications IS 'Daftar resep obat aktif pasien (Inhaler, Nebulizer, OAT, Bronkodilator, Mukolitik)';
COMMENT ON COLUMN public.medications.patient_effect IS 'Effect or symptom reported by the patient after using this medication.';

-- 5. Tabel Log Jadwal Konsumsi Obat (Pelacakan minum obat / hisap inhaler harian)
CREATE TABLE IF NOT EXISTS public.medication_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  medication_id UUID NOT NULL REFERENCES public.medications(id) ON DELETE CASCADE,
  patient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  scheduled_time TIME NOT NULL,
  scheduled_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('taken', 'missed', 'snoozed', 'pending')),
  taken_at TIMESTAMPTZ,
  snoozed_until TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS medication_logs_daily_schedule_uidx
  ON public.medication_logs (medication_id, scheduled_date, scheduled_time);

COMMENT ON TABLE public.medication_logs IS 'Catatan kepatuhan harian: diminum/dihisap (taken), terlewat (missed), ditunda (snoozed), menunggu (pending)';

-- 6. Tabel Artikel & Video Edukasi Kesehatan Paru & Pernapasan
CREATE TABLE IF NOT EXISTS public.education_articles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  disease_name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Respirasi & Pulmonologi',
  read_time_minutes INTEGER NOT NULL DEFAULT 5,
  is_published BOOLEAN NOT NULL DEFAULT true,
  summary TEXT,
  source_name TEXT,
  source_url TEXT,
  reviewed_by TEXT,

  -- Kolom Video Edukasi Kesehatan Pernapasan
  video_url TEXT,
  video_thumbnail_url TEXT,
  video_duration_seconds INTEGER DEFAULT 0,

  -- 4 Bagian Konten Monograf Klinis Terstruktur
  section_education JSONB NOT NULL DEFAULT '{"title": "Bagian 1: Edukasi Penyakit", "content": []}'::JSONB,
  section_prevention JSONB NOT NULL DEFAULT '{"title": "Bagian 2: Pencegahan & Pola Hidup", "content": []}'::JSONB,
  section_classification JSONB NOT NULL DEFAULT '{"title": "Bagian 3: Tipe & Klasifikasi", "content": []}'::JSONB,
  section_pharmacotherapy JSONB NOT NULL DEFAULT '{"title": "Bagian 4: Pengobatan & Farmakoterapi", "content": []}'::JSONB,

  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.education_articles IS 'Pustaka artikel dan video edukasi paru & pernapasan yang dikelola Dokter/Admin';
COMMENT ON COLUMN public.education_articles.video_url IS 'Tautan video edukasi paru (YouTube, Vimeo, MP4 Storage)';
COMMENT ON COLUMN public.education_articles.video_thumbnail_url IS 'Gambar sampul / thumbnail pratinjau video';
COMMENT ON COLUMN public.education_articles.video_duration_seconds IS 'Durasi video edukasi dalam satuan detik';

-- ==============================================================================
-- FUNGSI & PEMICU OTOMATIS (TRIGGERS & FUNCTIONS)
-- ==============================================================================

-- Fungsi Pembantu: Memeriksa peran akun aktif saat ini secara aman tanpa rekursi RLS
CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS public.user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

-- Fungsi Pemicu: Otomatis membuat data profil saat ada akun baru mendaftar di Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  assigned_role public.user_role;
  user_full_name TEXT;
BEGIN
  -- Roles are privileged data and must never come from user-editable auth metadata.
  assigned_role := 'patient';
  user_full_name := COALESCE(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1));

  INSERT INTO public.profiles (id, role, full_name, email, phone)
  VALUES (
    new.id,
    assigned_role,
    user_full_name,
    new.email,
    new.raw_user_meta_data->>'phone'
  )
  ON CONFLICT (id) DO UPDATE
  SET full_name = EXCLUDED.full_name,
      email = EXCLUDED.email;

  IF assigned_role = 'patient' THEN
    INSERT INTO public.patient_details (patient_id)
    VALUES (new.id)
    ON CONFLICT (patient_id) DO NOTHING;
  END IF;

  RETURN new;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Fungsi Pemicu untuk memperbarui waktu perubahan (updated_at)
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  new.updated_at = now();
  RETURN new;
END;
$$;

DROP TRIGGER IF EXISTS set_profiles_updated_at ON public.profiles;
CREATE TRIGGER set_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS set_patient_details_updated_at ON public.patient_details;
CREATE TRIGGER set_patient_details_updated_at BEFORE UPDATE ON public.patient_details FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS set_medications_updated_at ON public.medications;
CREATE TRIGGER set_medications_updated_at BEFORE UPDATE ON public.medications FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE OR REPLACE FUNCTION public.guard_patient_medication_effect_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF public.get_my_role() = 'patient'
     AND (to_jsonb(NEW) - 'patient_effect' - 'updated_at')
         IS DISTINCT FROM (to_jsonb(OLD) - 'patient_effect' - 'updated_at') THEN
    RAISE EXCEPTION 'Patients can only update the medication effect field.'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_patient_medication_effect_update ON public.medications;
CREATE TRIGGER guard_patient_medication_effect_update
  BEFORE UPDATE ON public.medications
  FOR EACH ROW EXECUTE FUNCTION public.guard_patient_medication_effect_update();

DROP TRIGGER IF EXISTS set_education_updated_at ON public.education_articles;
CREATE TRIGGER set_education_updated_at BEFORE UPDATE ON public.education_articles FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ==============================================================================
-- KEBIJAKAN KEAMANAN AKSES BARIS (ROW LEVEL SECURITY / RLS)
-- ==============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medication_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.education_articles ENABLE ROW LEVEL SECURITY;

-- 1. Kebijakan Keamanan Profil (Profiles)
CREATE POLICY "Pengguna dapat membaca profil sendiri atau Admin membaca semua"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id OR public.get_my_role() IN ('admin', 'superadmin'));

CREATE POLICY "Pengguna dapat memperbarui data profil dasar sendiri"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (
    (auth.uid() = id AND role = public.get_my_role())
    OR public.get_my_role() = 'superadmin'
  );

CREATE POLICY "Superadmin memiliki akses penuh ke seluruh profil"
  ON public.profiles FOR ALL
  USING (public.get_my_role() = 'superadmin');

-- 2. Kebijakan Keamanan Detail Pasien (Patient Details)
CREATE POLICY "Pasien membaca data medis sendiri atau Admin membaca data pasien"
  ON public.patient_details FOR SELECT
  USING (patient_id = auth.uid() OR public.get_my_role() IN ('admin', 'superadmin'));

CREATE POLICY "Pasien atau Admin dapat memperbarui detail medis"
  ON public.patient_details FOR UPDATE
  USING (patient_id = auth.uid() OR public.get_my_role() IN ('admin', 'superadmin'));

CREATE POLICY "Admin dapat membuat baris detail pasien baru"
  ON public.patient_details FOR INSERT
  WITH CHECK (public.get_my_role() IN ('admin', 'superadmin') OR patient_id = auth.uid());

-- 3. Kebijakan Keamanan Resep Obat (Medications)
CREATE POLICY "Pasien hanya melihat resep obat miliknya sendiri"
  ON public.medications FOR SELECT
  USING (patient_id = auth.uid() OR public.get_my_role() IN ('admin', 'superadmin'));

CREATE POLICY "Admin dapat menambahkan resep obat untuk pasien"
  ON public.medications FOR INSERT
  WITH CHECK (public.get_my_role() IN ('admin', 'superadmin'));

CREATE POLICY "Admin dapat mengubah resep obat pasien"
  ON public.medications FOR UPDATE
  USING (public.get_my_role() IN ('admin', 'superadmin'));

CREATE POLICY "Patients can update their own medication effect"
  ON public.medications FOR UPDATE
  USING (patient_id = auth.uid())
  WITH CHECK (patient_id = auth.uid());

CREATE POLICY "Admin dapat menghapus resep obat pasien"
  ON public.medications FOR DELETE
  USING (public.get_my_role() IN ('admin', 'superadmin'));

GRANT UPDATE (patient_effect) ON public.medications TO authenticated;

-- 4. Kebijakan Keamanan Log Minum Obat (Medication Logs)
CREATE POLICY "Pasien melihat log minum obat miliknya sendiri"
  ON public.medication_logs FOR SELECT
  USING (patient_id = auth.uid() OR public.get_my_role() IN ('admin', 'superadmin'));

CREATE POLICY "Pasien mencatat konfirmasi minum obat harian"
  ON public.medication_logs FOR INSERT
  WITH CHECK (patient_id = auth.uid() OR public.get_my_role() IN ('admin', 'superadmin'));

CREATE POLICY "Pasien memperbarui status minum obat"
  ON public.medication_logs FOR UPDATE
  USING (patient_id = auth.uid() OR public.get_my_role() IN ('admin', 'superadmin'));

-- 5. Kebijakan Keamanan Edukasi Kesehatan & Video (Education Articles)
CREATE POLICY "Semua orang dapat membaca artikel & menonton video edukasi yang terbit"
  ON public.education_articles FOR SELECT
  USING (is_published = true OR public.get_my_role() IN ('admin', 'superadmin'));

CREATE POLICY "Admin dapat membuat artikel dan menyematkan video edukasi baru"
  ON public.education_articles FOR INSERT
  WITH CHECK (public.get_my_role() IN ('admin', 'superadmin'));

CREATE POLICY "Admin dapat memperbarui artikel atau video edukasi"
  ON public.education_articles FOR UPDATE
  USING (public.get_my_role() IN ('admin', 'superadmin'));

CREATE POLICY "Admin dapat menghapus materi edukasi"
  ON public.education_articles FOR DELETE
  USING (public.get_my_role() IN ('admin', 'superadmin'));

-- Hapus akun Auth dengan pemeriksaan role di database, bukan dari aplikasi klien.
CREATE OR REPLACE FUNCTION public.admin_delete_user(target_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF auth.uid() IS NULL OR public.get_my_role() <> 'superadmin' THEN
    RAISE EXCEPTION 'Only a superadmin can delete managed users.' USING ERRCODE = '42501';
  END IF;
  IF target_user_id = auth.uid() THEN
    RAISE EXCEPTION 'A superadmin cannot delete their own account.' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = target_user_id AND role IN ('patient', 'admin')
  ) THEN
    RAISE EXCEPTION 'Only patient and admin accounts can be deleted.' USING ERRCODE = '42501';
  END IF;
  DELETE FROM auth.users WHERE id = target_user_id;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_delete_user(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_delete_user(uuid) TO authenticated;

-- ==============================================================================
-- DATA AWAL KHUSUS PENYAKIT PERNAPASAN & PARU-PARU (RESPIRASI & PULMONOLOGI)
-- ==============================================================================

INSERT INTO public.education_articles (
  title, disease_name, category, read_time_minutes, is_published, summary,
  video_url, video_thumbnail_url, video_duration_seconds,
  section_education, section_prevention, section_classification, section_pharmacotherapy
) VALUES 
(
  'Asma Bronkial: Panduan Pengendalian Sesak & Teknik Inhaler yang Benar',
  'Asma Bronkial',
  'Respirasi & Pulmonologi',
  7,
  true,
  'Panduan klinis mendalam mengenai inflamasi kronis saluran napas, identifikasi pemicu serangan asma, serta teknik tepat penggunaan MDI (Metered Dose Inhaler).',
  'https://www.youtube.com/watch?v=RssB_jXgEAA',
  'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?w=800&q=80',
  420,
  '{"title": "Bagian 1: Edukasi Penyakit", "content": ["Asma Bronkial adalah kelainan inflamasi kronis pada saluran pernapasan yang melibatkan banyak sel radang, menyebabkan penyempitan bronkus (bronkokonstriksi) yang bersifat reversibel.", "Gejala khas meliputi mengi (wheezing), sesak napas berat, dada terasa tertekan, dan batuk yang sering memburuk pada malam atau dini hari.", "Hiperreaktivitas bronkus membuat saluran napas sangat sensitif terhadap berbagai rangsangan lingkungan."]}'::JSONB,
  '{"title": "Bagian 2: Pencegahan & Pola Hidup", "content": ["Hindari pemicu alergen utama seperti debu tungau rumah, asap rokok, bulu binatang peliharaan, dan serbuk sari bunga.", "Gunakan masker saat beraktivitas di lingkungan berpolusi atau saat cuaca dingin ekstrem.", "Lakukan latihan pernapasan diafragma dan senam asma teratur saat kondisi asma stabil terkontrol.", "Selalu bawa inhaler pelega ke mana pun Anda bepergian untuk antisipasi serangan mendadak."]}'::JSONB,
  '{"title": "Bagian 3: Tipe & Klasifikasi", "content": ["Asma Intermiten: Gejala muncul kurang dari 1 kali seminggu, eksaserbasi singkat, fungsi paru (APE) ≥ 80%.", "Asma Persisten Ringan: Gejala lebih dari 1 kali seminggu tetapi kurang dari 1 kali sehari, APE ≥ 80%.", "Asma Persisten Sedang: Gejala terjadi setiap hari, membutuhkan bronkodilator setiap hari, mengganggu tidur dan aktivitas, APE 60-80%.", "Asma Persisten Berat: Gejala terus-menerus, aktivitas fisik sangat terbatas, sering kambuh pada malam hari, APE ≤ 60%."]}'::JSONB,
  '{"title": "Bagian 4: Pengobatan & Farmakoterapi", "content": ["Obat Pelega (Reliever): Short-Acting Beta-2 Agonist (SABA) seperti Salbutamol Inhaler untuk meredakan serangan bronkospasme akut dengan cepat.", "Obat Pengontrol (Controller): Inhaled Corticosteroid (ICS) seperti Budesonide atau Fluticasone yang wajib dihisap setiap hari secara teratur untuk menekan radang bronkus.", "Kombinasi ICS-LABA: Formoterol-Budesonide untuk asma derajat sedang hingga berat.", "Penting: Kumur mulut dengan air bersih sesudah menghisap inhaler kortikosteroid guna mencegah sariawan jamur (candidiasis oral)."]}'::JSONB
),
(
  'PPOK (Penyakit Paru Obstruktif Kronis): Manajemen Keterbatasan Aliran Udara',
  'PPOK (Penyakit Paru Obstruktif Kronis)',
  'Respirasi & Pulmonologi',
  8,
  true,
  'Tata laksana emfisema dan bronkitis kronis, rehabilitasi paru, penghentian merokok, dan pencegahan eksaserbasi akut.',
  'https://www.youtube.com/watch?v=3rU6XGjKx5A',
  'https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?w=800&q=80',
  480,
  '{"title": "Bagian 1: Edukasi Penyakit", "content": ["Penyakit Paru Obstruktif Kronis (PPOK) adalah penyakit paru progresif yang ditandai dengan hambatan aliran udara yang tidak sepenuhnya reversibel.", "Meliputi bronkitis kronis (batuk berdahak produktif kronis) dan emfisema (kerusakan dinding alveoli tempat pertukaran oksigen).", "Faktor risiko nomor satu di dunia adalah paparan asap rokok jangka panjang serta polusi asap biomassa (kayu bakar/arang)."]}'::JSONB,
  '{"title": "Bagian 2: Pencegahan & Pola Hidup", "content": ["Berhenti merokok secara total adalah satu-satunya intervensi yang terbukti memperlambat laju penurunan fungsi paru pada pasien PPOK.", "Latih pernapasan bibir terkatup (Pursed-Lip Breathing) untuk membantu mengeluarkan udara terjebak di paru-paru saat sesak.", "Ikuti program rehabilitasi paru dan latihan fisik ringan terpandu untuk memperkuat otot-otot pernapasan.", "Dapatkan vaksinasi Influenza tahunan dan vaksinasi Pneumokokus untuk mencegah infeksi paru berat."]}'::JSONB,
  '{"title": "Bagian 3: Tipe & Klasifikasi", "content": ["Derajat 1 (PPOK Ringan): VEP1/KVP < 70%, VEP1 ≥ 80% prediksi. Pasien mungkin belum menyadari keterbatasan fungsi paru.", "Derajat 2 (PPOK Sedang): VEP1/KVP < 70%, 50% ≤ VEP1 < 80% prediksi. Sesak mulai terasa saat aktivitas fisik sedang.", "Derajat 3 (PPOK Berat): VEP1/KVP < 70%, 30% ≤ VEP1 < 50% prediksi. Eksaserbasi berulang dan sesak saat aktivitas ringan.", "Derajat 4 (PPOK Sangat Berat): VEP1/KVP < 70%, VEP1 < 30% prediksi atau disertai gagal napas kronik."]}'::JSONB,
  '{"title": "Bagian 4: Pengobatan & Farmakoterapi", "content": ["Long-Acting Muscarinic Antagonist (LAMA): Tiotropium inhaler sekali sehari untuk menjaga bronkus tetap terbuka lebar.", "Long-Acting Beta-2 Agonist (LABA): Salmeterol atau Formoterol.", "Kortikosteroid Inhalasi: Ditambahkan pada pasien dengan riwayat eksaserbasi berulang atau kadar eosinofil darah tinggi.", "Terapi Oksigen Jangka Panjang (LTOT): Diindikasikan pada hipoksemia berat kronis (Saturasi Oksigen ≤ 88%)."]}'::JSONB
),
(
  'Tuberkulosis (TBC) Paru: Disiplin Terapi OAT & Pencegahan Penularan',
  'Tuberkulosis (TBC) Paru',
  'Infeksi Respirasi & Paru',
  9,
  true,
  'Panduan lengkap regimen 6 bulan Obat Anti Tuberkulosis (OAT), pencegahan TBC Resisten Obat (MDR-TB), dan etika batuk perlindungan keluarga.',
  'https://www.youtube.com/watch?v=IGZLKpnN-98',
  'https://images.unsplash.com/photo-1532938911079-1b06ac7ceec7?w=800&q=80',
  540,
  '{"title": "Bagian 1: Edukasi Penyakit", "content": ["Tuberkulosis adalah penyakit infeksi menular yang disebabkan oleh bakteri Mycobacterium tuberculosis yang paling sering menyerang jaringan parenkim paru.", "Penularan terjadi melalui droplet udara saat penderita TBC aktif batuk, bersin, atau berbicara.", "Gejala khas: Batuk berdahak lebih dari 2 minggu (bisa disertai bercak darah), demam subfebris, berkeringat di malam hari tanpa aktivitas, serta penurunan nafsu makan dan berat badan drastis."]}'::JSONB,
  '{"title": "Bagian 2: Pencegahan & Pola Hidup", "content": ["Terapkan etika batuk: Tutup mulut dan hidung dengan lengan atas bagian dalam atau tisu, lalu buang ke tempat sampah tertutup.", "Pastikan rumah memiliki sirkulasi udara yang baik dan pencahayaan matahari memadai, karena kuman TBC mati terpapar sinar ultraviolet matahari.", "Semua anggota keluarga serumah wajib menjalani pemeriksaan rontgen dada atau tes dahak (TCM) skrining kontak erat.", "Terapkan nutrisi tinggi kalori dan tinggi protein (TKTP) untuk mendukung imunitas pemulihan paru."]}'::JSONB,
  '{"title": "Bagian 3: Tipe & Klasifikasi", "content": ["TBC Sensitif Obat (SO): Kuman TBC masih peka terhadap seluruh regimen lini pertama OAT.", "TBC Resisten Obat (RO / MDR-TB): Kuman kebal terhadap minimal dua obat paling ampuh (Rifampisin dan Isoniazid), membutuhkan terapi lini kedua 9-24 bulan.", "TBC Ekstrapulmonal: Kuman menyebar ke organ luar paru seperti kelenjar getah bening, pleura, tulang belakang, atau selaput otak (meningitis TB)."]}'::JSONB,
  '{"title": "Bagian 4: Pengobatan & Farmakoterapi", "content": ["Paket Kombinasi Dosis Tetap (KDT / FDC): Menggabungkan 4 macam antibiotik khusus (Rifampisin, Isoniazid, Pirazinamid, dan Etambutol).", "Fase Intensif (2 Bulan Pertama): Diminum setiap hari secara ketat untuk membunuh kuman secara cepat dan menghentikan penularan.", "Fase Lanjutan (4 Bulan Berikutnya): Mengonsumsi Rifampisin dan Isoniazid untuk membasmi kuman persisten yang tertidur (dorman).", "Peringatan Medis: Jangan pernah putus obat di tengah jalan! Putus obat memicu resistensi kuman berbahaya (MDR-TB). Diminum saat perut kosong (pagi hari sebelum sarapan). Air seni akan berwarna kemerahan karena efek Rifampisin (kondisi normal tak berbahaya)."]}'::JSONB
),
(
  'Pneumonia: Deteksi Dini Infeksi Kantung Udara Paru Akut',
  'Pneumonia',
  'Infeksi Respirasi & Paru',
  6,
  true,
  'Pemahaman tanda bahaya pneumonia bakterial dan viral, saturasi oksigen, serta kepatuhan konsumsi antibiotik tuntas.',
  'https://www.youtube.com/watch?v=G8h3ZJ9c1vM',
  'https://images.unsplash.com/photo-1505751172876-fa1923c5c528?w=800&q=80',
  380,
  '{"title": "Bagian 1: Edukasi Penyakit", "content": ["Pneumonia (dikenal masyarakat sebagai paru-paru basah) adalah infeksi akut pada satu atau kedua kantung udara (alveoli) paru-paru.", "Kantung udara mengalami peradangan dan dipenuhi cairan eksudat atau nanah, sehingga kemampuan darah menyerap oksigen menurun drastis.", "Gejala: Demam menggigil tinggi, napas cepat dan sesak, nyeri dada tajam saat menarik napas dalam, dan batuk dengan dahak kental kehijauan/kuning."]}'::JSONB,
  '{"title": "Bagian 2: Pencegahan & Pola Hidup", "content": ["Dapatkan imunisasi Pneumokokus (PCV) dan Influenza untuk perlindungan maksimal saluran napas.", "Biasakan cuci tangan dengan sabun dan air mengalir guna mencegah penularan kuman ke mukosa hidung dan mulut.", "Pantau saturasi oksigen menggunakan pulse oximeter mandiri di rumah (waspadai jika SpO2 turun di bawah 95%).", "Cukupi kebutuhan cairan tubuh (2 liter air per hari) untuk membantu mengencerkan dahak kental di paru."]}'::JSONB,
  '{"title": "Bagian 3: Tipe & Klasifikasi", "content": ["Community-Acquired Pneumonia (CAP): Infeksi yang didapat di lingkungan masyarakat umum sehari-hari (tersering oleh Streptococcus pneumoniae).", "Hospital-Acquired Pneumonia (HAP): Infeksi yang didapat setelah 48 jam dirawat di rumah sakit oleh kuman yang lebih resisten.", "Aspiration Pneumonia: Terjadi saat makanan, minuman, atau muntahan terhirup masuk ke dalam percabangan bronkus paru."]}'::JSONB,
  '{"title": "Bagian 4: Pengobatan & Farmakoterapi", "content": ["Antibiotik Terarah: Sesuai anjuran dokter (golongan Makrolida seperti Azitromisin, atau Beta-laktam seperti Amoksisilin-Klavulanat). Wajib dihabiskan sampai hari terakhir!", "Mukolitik & Ekspektoran: N-Asetilsistein atau Erdostein untuk memecah ikatan dahak agar mudah dibatukkan keluar.", "Bronkodilator Nebulizer: Diberikan jika terdapat penyempitan saluran napas akut.", "Antipiretik: Parasetamol untuk meredakan demam dan nyeri dada pleuritik."] }'::JSONB
)
ON CONFLICT DO NOTHING;
