# AI Agent Development Guide — Stanser Export Manager

Dokumen ini adalah panduan teknis untuk AI Agent yang melanjutkan pengembangan **Stanser Export Manager**.

## 1. Lokasi File & Alur Kerja
- **Source of Truth (Edit di sini):** `extension/` di dalam folder project ini.
- **Lokasi Terpasang di Premiere:** `%APPDATA%\Adobe\CEP\extensions\QuickExportManager\`
- **Cara Deploy Setelah Edit:**
  - Jalankan `install.bat` (atau copy isi `extension/` ke `%APPDATA%\Adobe\CEP\extensions\QuickExportManager\`).
  - Minta user **tutup lalu buka ulang panel** di Premiere Pro (atau **restart Premiere Pro** jika `CSXS/manifest.xml` diubah).

## 2. Arsitektur & Batasan Teknis
- **Platform:** Adobe CEP (`CSXS 11+`, Premiere Pro `PPRO [14.0,99.9]`).
- **`extension/CSXS/manifest.xml`:** Mengaktifkan `--enable-nodejs` dan `--mixed-context`, sehingga `js/app.js` bisa memakai modul Node.js (`fs`, `path`, `os`, `child_process`).
- **`extension/jsx/host.jsx` (ExtendScript ES3):**
  - **Wajib ES3!** Jangan gunakan `const`, `let`, arrow function, template literal, atau `JSON.parse`/`JSON.stringify` bawaan.
  - Gunakan `eval("(" + paramsJson + ")")` untuk parsing JSON dan `_qeEscapeJson()` untuk output JSON.
  - `app.encoder.encodeSequence(..., 0)` menggunakan `removeUponCompletion = 0` agar antrean di Adobe Media Encoder tidak terhapus setelah selesai render.
- **`extension/js/app.js` (Frontend + Node.js):**
  - Data user disimpan terpisah di `%APPDATA%\QuickExportManager\config.json` dan file `.epr` di-copy ke `%APPDATA%\QuickExportManager\presets\` agar aman jika file asli dihapus.
  - Saat edit/hapus preset, file `.epr` lama di `presets/` dibersihkan otomatis agar tidak menumpuk.
  - Dialog pilih folder (`browseFolderToInput`) menggunakan PowerShell `OpenFileDialog` (`ValidateNames = $false`) agar tampil sebagai Modern Windows Explorer Dark Mode.
  - Fitur Backup & Share (`⋮`) membungkus `bundle.json` + folder `presets/` ke `.zip` menggunakan PowerShell `Compress-Archive` dan `Expand-Archive`.

## 3. Profil Pengguna
- User adalah pengguna akhir (non-coder). Selalu berikan instruksi yang ringkas, jelas, dan siap pakai tanpa meminta user mengedit kode atau menjalankan perintah terminal secara manual.
