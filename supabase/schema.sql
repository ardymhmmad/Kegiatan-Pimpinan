-- =====================================================================
-- SKEMA SUPABASE — Jadwal Kegiatan Pimpinan Multi-Bidang (BPKAD Kalsel)
-- Jalankan di SQL Editor SATU BLOK PER SATU (blok dipisah garis ====),
-- supaya jika ada error tidak menjalar ke blok berikutnya.
-- =====================================================================

-- ==================== BLOK 1: Enum peran ====================
CREATE TYPE public.user_role AS ENUM ('superadmin', 'staff_bidang');

-- ==================== BLOK 2: Tabel ====================
-- status_description & attendance_status = VARCHAR bebas (bukan enum)
CREATE TABLE public.divisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(150) NOT NULL,
  slug VARCHAR(100) UNIQUE NOT NULL,
  leader_name VARCHAR(150) NOT NULL DEFAULT '',
  leader_position VARCHAR(150) NOT NULL DEFAULT '',
  status_description VARCHAR(255) NOT NULL DEFAULT 'Kabid berhadir',
  status_note VARCHAR(255),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name VARCHAR(150) NOT NULL,
  role public.user_role NOT NULL DEFAULT 'staff_bidang',
  division_id UUID REFERENCES public.divisions(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  division_id UUID NOT NULL REFERENCES public.divisions(id) ON DELETE CASCADE,
  event_name VARCHAR(255) NOT NULL,
  location VARCHAR(255) NOT NULL DEFAULT '',
  start_time TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ NOT NULL,
  attendance_status VARCHAR(255) NOT NULL DEFAULT 'Kabid berhadir',
  description TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX schedules_division_start_idx ON public.schedules (division_id, start_time);

-- ==================== BLOK 3: Trigger updated_at ====================
CREATE OR REPLACE FUNCTION public.set_updated_at() RETURNS TRIGGER
LANGUAGE plpgsql AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

CREATE TRIGGER trg_divisions_updated BEFORE UPDATE ON public.divisions FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_profiles_updated  BEFORE UPDATE ON public.profiles  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_schedules_updated BEFORE UPDATE ON public.schedules FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ==================== BLOK 4: Trigger auth.users -> profiles ====================
-- role & division_id dibaca dari raw_APP_meta_data (hanya bisa diisi server/service role),
-- BUKAN user_metadata, supaya user tidak bisa menaikkan perannya sendiri lewat sign-up.
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, role, division_id)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email),
    COALESCE((NEW.raw_app_meta_data->>'role')::public.user_role, 'staff_bidang'),
    NULLIF(NEW.raw_app_meta_data->>'division_id', '')::UUID
  );
  RETURN NEW;
END $$;

CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ==================== BLOK 5: Realtime ====================
ALTER PUBLICATION supabase_realtime ADD TABLE public.divisions;
ALTER PUBLICATION supabase_realtime ADD TABLE public.schedules;
-- event DELETE membawa seluruh kolom lama (agar filter division_id cocok)
ALTER TABLE public.schedules REPLICA IDENTITY FULL;
ALTER TABLE public.divisions REPLICA IDENTITY FULL;

-- ==================== BLOK 6: Fungsi bantu RLS ====================
CREATE OR REPLACE FUNCTION public.is_superadmin() RETURNS BOOLEAN
LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'superadmin');
$$;

CREATE OR REPLACE FUNCTION public.get_auth_division_id() RETURNS UUID
LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT division_id FROM public.profiles WHERE id = auth.uid();
$$;

-- ==================== BLOK 7: RLS & kebijakan ====================
ALTER TABLE public.divisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schedules ENABLE ROW LEVEL SECURITY;

-- divisions
CREATE POLICY "divisions_select_publik" ON public.divisions FOR SELECT USING (true);
CREATE POLICY "divisions_superadmin_all" ON public.divisions FOR ALL TO authenticated
  USING (public.is_superadmin()) WITH CHECK (public.is_superadmin());
CREATE POLICY "divisions_staff_update_sendiri" ON public.divisions FOR UPDATE TO authenticated
  USING (id = public.get_auth_division_id()) WITH CHECK (id = public.get_auth_division_id());

-- profiles
CREATE POLICY "profiles_select_login" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "profiles_superadmin_all" ON public.profiles FOR ALL TO authenticated
  USING (public.is_superadmin()) WITH CHECK (public.is_superadmin());

-- schedules
CREATE POLICY "schedules_select_publik" ON public.schedules FOR SELECT USING (true);
CREATE POLICY "schedules_superadmin_all" ON public.schedules FOR ALL TO authenticated
  USING (public.is_superadmin()) WITH CHECK (public.is_superadmin());
CREATE POLICY "schedules_staff_bidang_sendiri" ON public.schedules FOR ALL TO authenticated
  USING (division_id = public.get_auth_division_id()) WITH CHECK (division_id = public.get_auth_division_id());

-- ==================== BLOK 8: Batasi kolom yang boleh diubah Staff Bidang ====================
-- Staf hanya boleh mengubah status_description & status_note. SQL Editor (auth.uid() NULL) tetap bebas.
CREATE OR REPLACE FUNCTION public.guard_division_update() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR public.is_superadmin() THEN RETURN NEW; END IF;
  IF NEW.name IS DISTINCT FROM OLD.name OR NEW.slug IS DISTINCT FROM OLD.slug
     OR NEW.leader_name IS DISTINCT FROM OLD.leader_name OR NEW.leader_position IS DISTINCT FROM OLD.leader_position THEN
    RAISE EXCEPTION 'Staff bidang hanya boleh mengubah status_description dan status_note';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_guard_division_update BEFORE UPDATE ON public.divisions
FOR EACH ROW EXECUTE FUNCTION public.guard_division_update();

-- ==================== BLOK 9 (opsional): Contoh data bidang ====================
-- Ganti dengan data asli. Slug dipakai pada URL /display/<slug>.
INSERT INTO public.divisions (name, slug, leader_name, leader_position) VALUES
  ('Bidang Anggaran', 'bidang-anggaran', 'Nama Kabid Anggaran', 'Kepala Bidang Anggaran'),
  ('Sekretariat', 'sekretariat', 'Nama Sekretaris', 'Sekretaris');

-- ==================== BLOK 10: Jadikan akun pertama Superadmin ====================
-- 1) Buat user lewat Dashboard > Authentication > Users (Add user, centang Auto Confirm).
-- 2) Ganti email di bawah lalu jalankan.
UPDATE public.profiles SET role = 'superadmin'
WHERE id = (SELECT id FROM auth.users WHERE email = 'admin@contoh.go.id');

-- =====================================================================
-- MIGRASI 002 — Pengaturan Sistem (teks header/footer + logo dinamis)
-- Jalankan di SQL Editor SATU BLOK PER SATU (dipisah garis ====).
-- Prasyarat: schema.sql (fungsi public.is_superadmin() & public.set_updated_at()).
-- =====================================================================

-- ==================== BLOK 1: Tabel app_settings (1 baris tetap id = 1) ====================
CREATE TABLE public.app_settings (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  top_banner_text TEXT NOT NULL DEFAULT 'SISTEM JADWAL KEGIATAN PIMPINAN - BPKAD PROVINSI KALIMANTAN SELATAN',
  institution_line_1 TEXT NOT NULL DEFAULT 'PEMERINTAH PROVINSI KALIMANTAN SELATAN',
  institution_line_2 TEXT NOT NULL DEFAULT 'BADAN PENGELOLA KEUANGAN DAN ASET DAERAH (BPKAD)',
  display_title TEXT NOT NULL DEFAULT 'JADWAL KEGIATAN PIMPINAN',
  footer_running_text TEXT NOT NULL DEFAULT 'INFORMASI: Perubahan jadwal pimpinan dikelola langsung oleh Staf Administrasi Bidang • Hubungi Subbagian Umum & Kepegawaian BPKAD Kalsel untuk koordinasi lintas bidang',
  logo_url TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.app_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- ==================== BLOK 2: Trigger updated_at ====================
CREATE OR REPLACE FUNCTION public.set_updated_at() RETURNS TRIGGER
LANGUAGE plpgsql AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

CREATE TRIGGER trg_app_settings_updated BEFORE UPDATE ON public.app_settings
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ==================== BLOK 3: Realtime ====================
ALTER PUBLICATION supabase_realtime ADD TABLE public.app_settings;
ALTER TABLE public.app_settings REPLICA IDENTITY FULL;

-- ==================== BLOK 4: RLS tabel app_settings ====================
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "app_settings_select_publik" ON public.app_settings FOR SELECT USING (true);
CREATE POLICY "app_settings_insert_superadmin" ON public.app_settings FOR INSERT TO authenticated
  WITH CHECK (public.is_superadmin());
CREATE POLICY "app_settings_update_superadmin" ON public.app_settings FOR UPDATE TO authenticated
  USING (public.is_superadmin()) WITH CHECK (public.is_superadmin());

-- ==================== BLOK 5: Bucket Storage publik brand-assets ====================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('brand-assets', 'brand-assets', true, 2097152,
        ARRAY['image/png', 'image/jpeg', 'image/svg+xml', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;

-- ==================== BLOK 6: RLS Storage (storage.objects) ====================
CREATE POLICY "brand_assets_select_publik" ON storage.objects FOR SELECT TO anon, authenticated
  USING (bucket_id = 'brand-assets');
CREATE POLICY "brand_assets_insert_superadmin" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'brand-assets' AND public.is_superadmin());
CREATE POLICY "brand_assets_update_superadmin" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'brand-assets' AND public.is_superadmin())
  WITH CHECK (bucket_id = 'brand-assets' AND public.is_superadmin());
CREATE POLICY "brand_assets_delete_superadmin" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'brand-assets' AND public.is_superadmin());

-- =====================================================================
-- MIGRASI 004 — Musik latar display
-- Jalankan di SQL Editor SATU BLOK PER SATU (dipisah garis ====).
-- Prasyarat: 002_app_settings.sql (tabel app_settings + bucket brand-assets).
-- =====================================================================

-- ==================== BLOK 1: URL file audio ====================
ALTER TABLE public.app_settings ADD COLUMN IF NOT EXISTS bg_music_url TEXT;

-- ==================== BLOK 2: Musik aktif/nonaktif (global) ====================
ALTER TABLE public.app_settings ADD COLUMN IF NOT EXISTS bg_music_enabled BOOLEAN NOT NULL DEFAULT true;

-- ==================== BLOK 3: Volume default 0–100 ====================
ALTER TABLE public.app_settings ADD COLUMN IF NOT EXISTS bg_music_volume INTEGER NOT NULL DEFAULT 40
  CHECK (bg_music_volume BETWEEN 0 AND 100);

-- ==================== BLOK 4: Bucket brand-assets menerima audio (maks 15 MB) ====================
-- Kebijakan RLS storage.objects dari 002 sudah berlaku untuk seluruh bucket brand-assets:
-- publik boleh SELECT; hanya superadmin boleh INSERT/UPDATE/DELETE. Batas logo 2 MB tetap dicek di form admin.
UPDATE storage.buckets
SET file_size_limit = 15728640,
    allowed_mime_types = ARRAY['image/png', 'image/jpeg', 'image/svg+xml', 'image/webp',
                               'audio/mpeg', 'audio/mp3', 'audio/ogg', 'audio/wav', 'audio/x-wav', 'audio/wave']
WHERE id = 'brand-assets';

-- =====================================================================
-- MIGRASI 005 — Kegiatan broadcast / lintas bidang (dibuat Superadmin)
-- Jalankan di SQL Editor SATU BLOK PER SATU (dipisah garis ====).
-- =====================================================================

-- ==================== BLOK 1: group_id (penanda satu kegiatan broadcast) ====================
ALTER TABLE public.schedules ADD COLUMN IF NOT EXISTS group_id UUID;

-- ==================== BLOK 2: is_global (penanda kegiatan lintas bidang) ====================
ALTER TABLE public.schedules ADD COLUMN IF NOT EXISTS is_global BOOLEAN NOT NULL DEFAULT false;

-- ==================== BLOK 3: Index group_id ====================
CREATE INDEX IF NOT EXISTS schedules_group_idx ON public.schedules (group_id) WHERE group_id IS NOT NULL;

-- ==================== BLOK 4: Staff Bidang tidak boleh mengubah/menghapus kegiatan broadcast ====================
-- Staff tetap bisa MEMBACA semua jadwal (policy SELECT publik), tetapi hanya mengelola baris
-- milik bidangnya yang BUKAN broadcast. Superadmin tetap penuh lewat policy "schedules_superadmin_all".
DROP POLICY IF EXISTS "schedules_staff_bidang_sendiri" ON public.schedules;

CREATE POLICY "schedules_staff_bidang_sendiri" ON public.schedules FOR ALL TO authenticated
  USING (division_id = public.get_auth_division_id() AND is_global = false)
  WITH CHECK (division_id = public.get_auth_division_id() AND is_global = false AND group_id IS NULL);


