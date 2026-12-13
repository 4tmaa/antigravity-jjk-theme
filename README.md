# antigravity-jjk-theme

Tema kustom **Jujutsu Kaisen** (HD Wallpaper + mode ASCII opsional, *Domain Expansion Bar*, dan *frosted-glass glowing composer*) yang ringan dan **100% offline** untuk aplikasi desktop Antigravity.

> **Disclaimer:**
> - Ini adalah **mod komunitas tidak resmi**, tidak berafiliasi dengan atau didukung oleh Google. Mod ini menambal file lokal `app.asar` (dengan backup otomatis) — **gunakan dengan risiko sendiri (*use at your own risk*)**.
> - Ini adalah **proyek fan-made non-komersial** (gratis). *Jujutsu Kaisen* dan seluruh karakter/elemen terkait adalah hak cipta milik Gege Akutami / Shueisha / MAPPA.

## Fitur Utama
- **4 Tema HD 1280×720 (Embedded Offline):**
  - **Unlimited Void** (*Gojo Satoru* — Midnight Indigo, Cyan & Hollow Purple)
  - **Malevolent Shrine** (*Ryomen Sukuna* — Crimson & Ember Obsidian)
  - **Black Flash** (*Kokusen* — Scarlet & Magenta Cursed Lightning)
  - **Ten Shadows** (*Megumi Fushiguro* — Cursed Teal & Indigo)
- **3 Mode Tampilan:** `HD Wallpaper` (default, tajam & hemat CPU dengan partikel halus), `ASCII + Glow`, dan `Pure ASCII` (*ASCII*, *Braille*, *Blocks*, *Katakana*).
- **Domain Bar di Atas Chat:** Menampilkan kanji & nama domain aktif (`領域展開 · UNLIMITED VOID`, dll.) + 4 tombol dot ganti tema cepat.
- **Glowing Glass Composer:** Efek *frosted glass*, garis energi kutukan tipis di bibir atas kotak chat, aura glow saat fokus mengetik, dan tombol kirim bertema.
- **Panel JJK Themes Grid 2×2:** Buka lewat tombol **JJK** di pojok kanan bawah atau shortcut **`Ctrl+Alt+W`** (`Cmd+Option+W` di macOS).

## Keamanan & Privasi
- **100% Offline:** Nol panggilan jaringan (`fetch`), nol auto-update dari internet.
- **Preload Only:** Hanya menyuntikkan UI/CSS/Canvas di `dist/preload.js` (tidak menyentuh `dist/main.js` maupun `dist/utils.js`).
- **Tanpa Akses Data/Token:** Tidak membaca `csrfToken`, tidak memanggil RPC kuota, dan tidak membaca file percakapan.
- **Tanpa Native Binary / Background Task:** Tidak mengompilasi `.exe` dan tidak membuat Scheduled Task.

## Prasyarat
- Node.js 18 atau lebih baru.
- Antigravity Desktop (Windows atau Linux; build macOS yang *signed* otomatis ditolak agar tidak merusak *code signature*).

## Cara Menggunakan

Pastikan **Antigravity sudah ditutup sepenuhnya** (termasuk ikon di system tray) sebelum menjalankan `install` atau `uninstall`.

```powershell
# 1. Cek status instalasi & kompatibilitas (tidak mengubah file)
node .\manage-jjk-theme.cjs status

# 2. Simulasi dry-run repack & validasi SHA-256 (tidak mengubah file)
node .\manage-jjk-theme.cjs verify

# 3. Pasang tema (otomatis membuat backup app.asar.jjk-theme.backup)
node .\manage-jjk-theme.cjs install

# 4. Kembalikan ke tampilan asli Antigravity
node .\manage-jjk-theme.cjs uninstall
```

Jika lokasi `app.asar` tidak terdeteksi otomatis, kirim path-nya sebagai argumen:

```powershell
node .\manage-jjk-theme.cjs install "C:\Users\<User>\AppData\Local\Programs\antigravity\resources\app.asar"
```

## Menjalankan Tes Lokal
```powershell
node .\test-manage-jjk-theme.cjs
```

## Lisensi
Kode dalam repositori ini dilisensikan di bawah [MIT License](LICENSE).
