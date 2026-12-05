// Salin file ini ke src/features/namafitur.js (tanpa awalan "_") -> tab baru otomatis muncul.
// roles: daftar jabatan yang boleh melihat tab (hapus baris roles = semua jabatan).
// Tabel/kolom baru: buat file supabase/migrations/000X_nama.sql, lengkap dengan RLS.
export default ({ SB, run, $, esc, fmt, toast, me }) => ({
  id: 'contoh', label: 'Contoh', roles: ['owner'],
  async render() {
    $('#main').innerHTML = `<h2>Fitur baru</h2><div class="card">Halo ${esc(me().nama)}</div>`;
  }
});
