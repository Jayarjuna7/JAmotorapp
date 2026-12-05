# JAMotor Workshop System (proyek build)
Arsitektur: Vite (frontend PWA) + Supabase (PostgreSQL, Auth, Storage, Realtime) + Cloudflare Pages (hosting). Semua di cloud, gratis untuk 5-20 akun.

## Pertama kali
1. Supabase: buat project, matikan "Allow new users to sign up" (Authentication > Providers > Email).
2. `cp .env.example .env`, isi URL dan anon key (Project Settings > API).
3. Database: `npx supabase login && npx supabase link --project-ref REF && npx supabase db push` (menjalankan supabase/migrations).
   Atau tempel isi `0001_init.sql` di SQL Editor. Lalu jadikan akun Anda Owner (baris update di akhir file).
4. `npm install && npm run dev` untuk mencoba di komputer; `npm run build` menghasilkan folder `dist`.

## Deploy otomatis (cloud)
Push ke GitHub (branch main). Isi Settings > Secrets > Actions:
SUPABASE_PROJECT_REF, SUPABASE_ACCESS_TOKEN, SUPABASE_DB_PASSWORD, VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID.
Setiap push: migrasi database dijalankan lalu situs dibangun dan dipublikasikan ke Cloudflare Pages (buat project Pages bernama `jamotor` dahulu).
Bila 0001 sudah dijalankan manual: `npx supabase migration repair 0001 --status applied`.

## Menambah fitur
- Tab baru: salin `src/features/_template.js` menjadi `src/features/nama.js`; tab otomatis muncul sesuai `roles`.
- Tabel/kolom baru: tambah `supabase/migrations/0002_nama.sql` (selalu sertakan RLS), push ke main.
- Pasca-rilis, pengguna mendapat versi baru otomatis saat membuka ulang aplikasi. Naikkan `V` di public/sw.js bila perlu.

## APK
Setelah situs live (HTTPS): pwabuilder.com > masukkan alamat > Package for Android. APK cukup dibuat ulang hanya bila ikon/nama berubah; fitur baru tidak perlu APK baru.
