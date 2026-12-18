# Stanser Export Manager (Premiere Pro CEP Extension)

Panel export cepat untuk Adobe Premiere Pro dengan dukungan preset `.epr` kustom, penamaan otomatis, folder output relatif, dan backup/share antar PC.

## Cara Install (atau Update)
1. Klik 2x **`install.bat`**.
2. Restart Adobe Premiere Pro.
3. Buka menu: **Window → Extensions → Stanser Export Manager**.

> **Catatan:** Data preset & Global Setup Anda tersimpan terpisah di `%APPDATA%\QuickExportManager\`, sehingga melakukan update lewat `install.bat` tidak akan menghapus preset yang sudah Anda simpan.

## Struktur Project
- `extension/` — Source code panel CEP (`CSXS/manifest.xml`, `index.html`, `css/style.css`, `js/app.js`, `jsx/host.jsx`).
- `install.bat` — Script installer otomatis (copy ke `%APPDATA%\Adobe\CEP\extensions\QuickExportManager` dan aktifkan `PlayerDebugMode`).
- `README.md` — Dokumentasi project.

## Fitur Utama
- **Mode Export:** Toggle antara **Adobe Media Encoder** (antrean tetap tersimpan setelah selesai) dan **Direct Premiere**.
- **Range & Conflict:** Pilihan *Entire Sequence*, *In/Out*, *Work Area*, serta *Auto Versi (`_v01`)* atau *Overwrite*.
- **Kelola Preset:**
  - File `.epr` otomatis di-copy ke penyimpanan internal (`%APPDATA%\QuickExportManager\presets\`), aman meskipun file asli dihapus/pindah.
  - Template nama per-preset dengan token `{seq}`, `{proj}`, `{preset}`, `{date}`, `{time}`.
  - Folder output per-preset (opsional, relatif terhadap `.prproj`) dengan tombol **Browse** (Modern File Explorer).
- **Global Setup:** Folder output relatif default, Global Prefix/Suffix, dan format kustom `{date}` (default `YYMMDD`) & `{time}` (default `HH.mm`).
- **Backup & Share (`⋮`):** Export & Import paket `.zip` berisi `.epr` + konfigurasi, lengkap dengan checklist & pencarian preset.
