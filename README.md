# Sistem Jadwal Kegiatan Pimpinan Multi-Bidang — BPKAD Prov. Kalsel
Vue 3 + Vite + Tailwind + Pinia + Vue Router · Supabase (Postgres, Auth, RLS, Realtime) · Vercel

## Setup
1. **Supabase (project baru)** — SQL Editor: jalankan `supabase/schema.sql` blok demi blok (1 → 10).
   Lalu **Authentication → Providers → Email → matikan "Allow new users to sign up"**.
2. Buat user pertama di Dashboard (Auto Confirm), jalankan BLOK 10 untuk menjadikannya Superadmin.
3. **Vercel** → import repo, Framework: Vite. Environment Variables:
   `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (lihat `.env.example`).
   `SUPABASE_SERVICE_ROLE_KEY` rahasia: jangan diberi awalan `VITE_`.
4. Dev lokal: `npm i` lalu `vercel dev` (agar `/api/admin-users` jalan; `npm run dev` saja tidak menjalankan API).
5. Layar TV: buka `https://<domain>/display/<slug>` pada Fully Kiosk / Chrome `--kiosk`.

Logo: ganti `public/logo-placeholder.svg` (atau ubah path `<img>` di `DisplayView.vue` & `LoginView.vue`).
