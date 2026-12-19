# Stanser Export Manager (Premiere Pro & After Effects CEP Extension)

Panel export & antrean cepat untuk Adobe Premiere Pro dan Adobe After Effects dengan dukungan preset `.epr` (Premiere) & *Output Module Templates* (After Effects), penamaan otomatis, folder output relatif, dan backup/share antar PC.

## Cara Install (atau Update)
1. Klik 2x **`install.bat`**.
2. Restart Adobe Premiere Pro / After Effects.
3. Buka menu: **Window → Extensions → Stanser Export Manager**.

> **Catatan:** Data preset & Global Setup Anda tersimpan terpisah di `%APPDATA%\QuickExportManager\`, sehingga melakukan update lewat `install.bat` tidak akan menghapus preset yang sudah Anda simpan.

## Struktur Project
- `extension/` — Source code panel CEP (`CSXS/manifest.xml`, `index.html`, `css/style.css`, `js/app.js`, `jsx/host.jsx` untuk Premiere Pro, `jsx/host_ae.jsx` untuk After Effects).
- `install.bat` — Script installer otomatis (copy ke `%APPDATA%\Adobe\CEP\extensions\QuickExportManager` dan aktifkan `PlayerDebugMode`).
- `README.md` — Dokumentasi project.

## Fitur Utama
- **Mode Export:**
  - **Premiere Pro:** Toggle antara **Adobe Media Encoder** (antrean tetap tersimpan setelah selesai) dan **Direct Premiere**.
  - **After Effects:** Toggle antara **Adobe Media Encoder** (`Queue in AME`) dan **Direct After Effects** (menambahkan ke AE Render Queue).
- **Range & Conflict:**
  - **Premiere Pro:** *Entire Sequence*, *Sequence In / Out*, *Work Area*.
  - **After Effects:** *Length of Comp*, *Work Area*.
  - Konflik file: *Auto Version (`_v01`)*, *Replace*, atau *Ask Every Time*.
- **Kelola Preset:**
  - **Premiere Pro:** File `.epr` otomatis di-copy ke penyimpanan internal (`%APPDATA%\QuickExportManager\presets\`), aman meskipun file asli dihapus/pindah.
  - **After Effects:** Menggunakan **Output Module Templates** bawaan/kustom After Effects.
  - Template nama per-preset dengan token `{seq}`, `{proj}`, `{preset}`, `{date}`, `{time}`.
  - Folder output per-preset (opsional, relatif terhadap file project `.prproj` / `.aep`) dengan tombol **Browse** (Modern File Explorer).
- **Global Setup:** Folder output relatif default, Global Prefix/Suffix, dan format kustom `{date}` (default `YYMMDD`) & `{time}` (default `HH.mm`).
- **Backup & Share (`⋮`):** Export & Import paket `.zip` berisi preset (`.epr` / *Output Module Templates*) + konfigurasi, lengkap dengan checklist & pencarian preset.
