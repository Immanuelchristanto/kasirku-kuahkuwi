# KASIRKU — Kedai Kuah Kuwi Surabaya

Aplikasi web demo **Self-Order QR Meja + Kasir/POS + KDS + Portal Owner** untuk Kedai Kuah Kuwi Surabaya (Gunung Anyar). Tanpa backend: seluruh data disimpan di `localStorage` dan tersinkron antar-tab.

Stack: React 18 + TypeScript + Vite + Tailwind CSS + lucide-react + recharts + qrcode.react.

## Menjalankan

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # cek tipe (tsc -b) + build produksi ke dist/
npm run preview    # sajikan hasil build (http://localhost:4173)
```

Butuh Node 18+ (diuji di Node 26). Untuk demo di laptop, cukup `npm run dev` lalu buka `http://localhost:5173`.

## Akun demo

| Peran | Username | Password | PIN |
|---|---|---|---|
| Owner | `owner` | `kuahkuwi123` | `481210` |
| Kasir | `kasir` | `kasir123` | `593702` |
| Dapur (Wok & Kuah) | `dapur` | `dapur123` | `264808` |
| Dapur (Mie & Fryer) | `dapur2` | `dapur123` | `735119` |
| Produksi & Bar | `produksi` | `prod123` | `916424` |

Halaman login juga punya blok **Akses Cepat Demo** (Masuk Kasir / Dapur / Owner) dengan animasi verifikasi yang sama.

**Dua pintu masuk saja:** staf (owner, kasir, dapur) lewat `/staf`; pelanggan lewat scan QR meja → `/pelanggan/:meja` (terpisah total dari tampilan staf). Owner mencetak QR Meja 01–12 di menu **QR Meja Pelanggan** (`/owner/qr`).

## Daftar menu (seed, 29 item, sesuai daftar pemilik)

Semua item di bawah berdiri sendiri dan bisa dipesan (foto lokal di `public/food/`, sumber Wikimedia Commons):

- **Noodle:** Mie Jebew 11.000 (pedas manis) · Mie Gurih 11.000 (manis gurih) · + Bakar Keju 5.000 · Bakmi Polos 10.000 · Bakmi Original 14.000 · Bakmi Ayam Panggang 18.000 · Bakmi Latte 21.000 · Bakmi Laksa 21.000
- **AddOns:** Sosis Jumbo Goreng/Rebus 5.000 (pilih sajian) · Gyoza Rebus/Goreng 3.000 (pilih sajian)
- **Takeaway:** Mie Jebew lv 1-3 0 · Mie Jebew lv 4-6 1.000 · Chili Oil 3.000
- **Gyoza:** Gyoza Goreng 14.000 · Gyoza Panggang 14.000 · Gyoza Pedas (goreng/rebus) 16.000 · Gyoza Kuah (ori/pedas/laksa) 16.000 · Gyoza Mentai 16.000 · Gyoza Kuah Keju (goreng/rebus) 16.000 · Gyoza Mix 25.000
- **Additional:** Cireng Kuah Keju 11.000 · Kentang Mentai 12.000
- **Drink:** Es Batu 1.000 · Air Mineral 4.000 · Jasmine Tea 5.000 · Lemon Tea 7.000 · Lychee Tea 7.000 · Matcha 10.000 · Thai Tea 10.000

## Route & hak akses

| Route | Akses | Catatan |
|---|---|---|
| `/` | publik | diarahkan ke `/staf` (pintu masuk staf) |
| `/staf` | publik | login tunggal staf (owner/kasir/dapur); jika sudah ada sesi aktif → beranda peran |
| `/login` | publik | dialihkan ke `/staf` (query ikut terbawa) |
| `/pelanggan/:meja` | publik | halaman pelanggan saja; Meja 01–12; tidak valid → 404. `/pelanggan` → `/pelanggan/07` |
| `/order/:tableId` | publik | QR lama, dialihkan ke `/pelanggan/:tableId` |
| `/kasir/transaksi`, `/kasir/verifikasi`, `/kasir/riwayat` | `kasir` | tanpa sesi → `/staf`; sesi peran lain → beranda perannya |
| `/kds` | `dapur`, `produksi` | |
| `/owner/menu`, `/owner/laporan`, `/owner/pegawai`, `/owner/qr` | `owner` | `/owner/qr` = cetak/unduh QR Meja 01–12 (base URL bisa diubah, mis. IP LAN) |
| `/500` | publik | halaman demo error 500 |
| `*` | publik | halaman 404 |

- **Sesi per tab** (`sessionStorage`), sehingga 4 tab bisa memegang 4 peran sekaligus; data tetap satu store bersama.
- **Idle 60 menit**: aktivitas (`pointerdown`, `keydown`, `wheel`, `touchstart`) memperbarui `lastActive`; pengecek tiap 10 detik menutup sesi dan menampilkan modal **“Sesi Anda Telah Berakhir”** (AUTH-07) di `/staf`.
- **Identitas pelanggan per tab**: `sessionStorage` menyimpan `kasirku_customer_<meja>`; keranjang dan riwayat pesanan pelanggan disimpan per `customerId`, sehingga pelanggan baru di meja yang sama tidak melihat keranjang/pesanan orang lain atau data seed. Pesanan pelanggan tetap muncul di Kasir → Verifikasi (“Pesanan Pelanggan”).
- Akun yang dibekukan owner tidak bisa login (pesan “Akun ini sedang dibekukan…”), dan sesi yang masih terbuka akan dikeluarkan saat store tersinkron.

## Aturan data

- `pb1 = Math.round(subtotal × 0,10)`, `total = subtotal + pb1` di semua layar. Harga menu selalu belum termasuk PB1.
- Margin = `round((harga − HPP) / harga × 100)`.
- Format Rupiah `id-ID` tanpa desimal; waktu WIB live.
- Uji hitungan: Mie Jebew 11.000 + Gyoza Goreng 14.000 = **25.000**; PB1 **2.500**; total **27.500**. (Contoh lama 98.000/9.800/107.800 tidak berlaku lagi setelah menu diganti.)
- Kunci penyimpanan: `kasirku_kuahkuwi_state_v1` (store), `kasirku_session_v1` (sesi tab), `kasirku_expired_v1` (penanda modal sesi berakhir). Sinkronisasi: `BroadcastChannel('kasirku_kuahkuwi_sync')` + fallback event `storage`.
- Seed dibuat ulang otomatis bila berganti hari (`meta.seedDay`) atau versi store berubah (`STORE_VERSION`). Tombol **Reset Data Demo** di Demo Dock juga mengembalikan seed.
- Seed hari ini: **22 transaksi lunas** (16 riwayat historis + 6 tiket KDS) dengan total omzet awal **Rp 677.600**; 3 antrean verifikasi (Meja 07 Rp 35.200, Meja 03 Rp 20.900, Meja 12 Rp 31.900); 6 tiket KDS (2 DITERIMA, 1 DIPROSES, 3 SELESAI); 2 panggilan bantuan (1 terkirim, 1 ditangani); 6 transaksi lunas kemarin untuk pembanding; log aktivitas. Semua KPI Owner dihitung dari transaksi lunas hari ini (angka di atas hanya kondisi seed — berubah mengikuti transaksi demo).
- Katalog seed berisi 29 menu (MN-001 s.d. MN-029; MN-015 Gyoza Panggang dan MN-022 Kentang Mentai stok 0). Kategori: Noodle, AddOns, Takeaway, Gyoza, Additional, Drink. `STORE_VERSION = 4`. T6 menambah MN-030.
- Kasir bisa mengetik nomor meja sendiri (input angka 1–99) di POS; nomor meja tidak lagi dibatasi pilihan 1–12.

## State demo lewat query `?state=`

State yang tidak punya pemicu alami disediakan lewat query string (dokumentasi parameter yang kami rancang sendiri):

| Route | Nilai `state` | Tampilan |
|---|---|---|
| `/kasir/transaksi` | `loading` | skeleton KSR-06 (bertahan) |
| | `gagal` | KSR-07 gagal muat + Muat Ulang |
| | `gagal-simpan` | KSR-09: Simpan Pesanan pertama gagal, keranjang tetap aman, simpan kedua berhasil |
| `/kasir/verifikasi` | `loading` | skeleton KSR-15 |
| `/kasir/riwayat` | `loading` | skeleton KSR-21 |
| | `gagal` | KSR-22 gagal muat + Muat Ulang |
| `/kds` | `loading` | skeleton KDS-05 |
| `/owner/menu` | `loading` | skeleton OWN-06 |
| | `empty` | OWN-05 kosong (impor CSV + unduh template) |
| | `gagal` | OWN-08 banner gagal muat + Coba Lagi |
| | `nihil` | OWN-07 pencarian nihil + reset |
| `/owner/laporan` | `loading` | shimmer OWN-15 (teks “PB1 10%”) |
| | `gagal` | OWN-16 gagal muat + Muat Ulang Laporan |
| | `kosong` / `empty` | OWN-14 belum ada transaksi lunas |
| `/owner/pegawai` | `loading` | skeleton |
| | `empty` | OWN-25 kosong |
| | `nihil` | OWN-24 pencarian nihil |
| `/staf?expired=1` | — | modal AUTH-07 langsung terbuka (alias `/login?expired=1` tetap jalan) |
| `/500` | — | halaman AUTH-09 |

State lain dipicu alami:
- **Kosong**: verifikasi tanpa antrean (konfirmasi/tolak semua), riwayat tanpa hasil (cari teks acak atau kombinasi filter), KDS kosong (setelah “Selesaikan Semua” + arsipkan semua).
- **Offline**: KSR-08 (transaksi) dan KSR-16 (verifikasi) muncul saat browser offline; AUTH-06 muncul saat login ketika offline.
- **T5 KDS**: tombol **Putus KDS** di Demo Dock.
- **Error 500**: `/500` atau error render tak terduga (ErrorBoundary menampilkan rincian teknis + Muat Ulang + Hubungi Teknisi).

## Demo Dock [TANPA DESAIN]

Pill “Demo” di kiri bawah, dapat diminimalkan/dibuka:
- **Pindah peran**: Pelanggan 07, Kasir, KDS, Owner, Login.
- **Buka di Tab Baru**: membuka halaman saat ini di tab baru; sesi peran ikut lewat hash `#kasirku-session=<empId>` lalu hash dibersihkan dari URL (sessionStorage tetap per tab).
- **Simulasikan Order QRIS**: menambah order QRIS `menunggu` dengan `paymentClaimed=true` (Meja pertama yang kosong dari daftar 06, 09, 10, …) + tercatat di Log Aktivitas.
- **Putus/Pulih KDS**: mengubah `settings.kdsOffline`.
- **Reset Data Demo**: konfirmasi dulu; sesi login tetap aktif.

Di halaman Pelanggan (`/pelanggan/:meja`), pill yang terlipat dipindah ke slot header (`#demo-dock-slot`) agar tidak menutupi kartu menu atau tombol keranjang. Saat panel dibuka, panel muncul di kiri bawah di atas bar keranjang mobile.

## Alur demo 4 tab (skrip presentasi)

Buka **satu jendela browser** dengan 4 tab (disarankan lewat Demo Dock → “Buka di Tab Baru” atau salin URL; login di tiap tab).

1. **Tab 1 — Pelanggan** `/pelanggan/07` (atau scan QR Meja 07 dari Owner → **QR Meja Pelanggan**)
   - Klik **Tambah** pada *Mie Jebew* (kategori Noodle) → **Masukkan 1 Porsi ke Keranjang**; lalu kategori **Gyoza** → *Gyoza Goreng* → **Masukkan 1 Porsi ke Keranjang**.
   - Keranjang hanya berisi 2 item itu: Subtotal Rp 25.000, PB1 10% Rp 2.500, TOTAL **Rp 27.500**.
   - **Lanjut ke Pembayaran** → **QRIS Dinamis** → **Lanjut ke Konfirmasi** → **Kirim Pesanan ke Kasir**.
   - Panel QRIS: timer 15:00, QR, nominal Rp 27.500, **Unduh QR** / **Cetak QR** → klik **[Demo] Simulasikan Pembayaran Berhasil** → status **Menunggu Verifikasi Kasir**.
   - Buka tab kedua ke `/pelanggan/07`: keranjang & pesanan tab itu kosong (tidak tercampur dengan pelanggan pertama atau data seed).
2. **Tab 2 — Kasir** login `kasir / kasir123` → menu **Verifikasi**
   - Kartu **“Meja 07 · Pesanan Pelanggan”** Rp 27.500 (Mie Jebew + Gyoza Goreng) muncul di antrean; klik **Konfirmasi** → **Ya, Konfirmasi & Kirim Dapur**.
   - Tab Pelanggan otomatis berubah menjadi **Diterima Dapur** + “Pembayaran QRIS Rp 27.500 sudah lunas”.
   - Di **Transaksi**, kolom **Nomor Meja** bisa diketik manual (mis. 5 atau 23); kosong/invalid memblokir simpan.
3. **Tab 3 — KDS** login `dapur / dapur123`
   - Tiket baru masuk kolom **DITERIMA** (badge T4 + bel ganda). Klik **Mulai Diproses** → tab Pelanggan menjadi **Dimasak**; centang **Sudah Matang** tersinkron; **Tandai Selesai** → **Siap Diantar**; **Selesai Diantar** → tiket diarsipkan.
   - Demo **T5**: Demo Dock → **Putus KDS** → banner merah “KONEKSI TERPUTUS — MENCARI SINYAL POS (PERCOBAAN KE-N)”, gateway, “Offline Cache: N Tiket Terlindungi”; tiket tetap bisa diproses. Klik **Sambungkan Kembali** → spinner → banner hijau “KONEKSI KEMBALI NORMAL • SINKRON SUKSES” (tertutup otomatis 5 detik).
4. **Tab 4 — Owner** login `owner / kuahkuwi123`
   - **Laporan**: Omzet Bersih, Tunai, QRIS, AOV dihitung dari transaksi lunas hari ini (termasuk order tadi); tren per jam, donat metode, bar saluran, 5 hidangan terlaris, rekap shift, ekspor PDF/CSV.
   - **QR Meja Pelanggan**: 12 kartu QR (`/pelanggan/01` … `/pelanggan/12`). Ganti **Alamat Aplikasi** ke IP LAN laptop (mis. `http://192.168.1.88:5173`) agar QR bisa di-scan kamera HP; **PNG** untuk unduh per meja, **Cetak Semua QR** untuk A4.
   - **Kelola Menu**: tombol **Tambah Menu Baru** → **Isi Contoh Cepat (T6)** → SKU `MN-030`, *Bakmi Pedas Gila*, 16.000, HPP 7.500, stasiun Wok & Kuah → **Simpan Menu**. Coba SKU duplikat / HPP > harga untuk melihat validasi.
   - Toggle **TERSEDIA/HABIS** pada *Gyoza Panggang* (atau menu lain) → tab Pelanggan menampilkan kartu “Stok Habis” dan kartu Kasir ter-disable; toggle balik untuk memulihkan.
   - **Kelola Pegawai**: tambah pegawai dengan PIN `593702` → ditolak + saran PIN unik; **Bekukan** pegawai; **Log Aktivitas** selalu ada di header & sidebar semua halaman Owner.
5. **T2** sudah terlihat di setiap login: tombol berubah menjadi **MEMVERIFIKASI SESI...** + spinner, input `readOnly`, teks “Menghubungkan ke server autentikasi Kedai Kuah Kuwi...”, ±650 ms, lalu masuk ke workspace peran.

Catatan: pendaftaran order dan verifikasi memakai `BroadcastChannel`; beri jeda ±0,5–1 detik antar-tab agar animasi terlihat.

## Perbaikan demo terakhir (6 poin) — terverifikasi

Skrip `verify6.mjs` (Playwright, di luar repo) lulus semua setelah perubahan terakhir:
- Login staf tunggal di `/staf` (owner/kasir/dapur), tanpa tautan pelanggan di halaman staf; `/` dan `/login` → `/staf`.
- Scan QR meja → `/pelanggan/:meja`; Owner `/owner/qr` merender 12 QR, base URL bisa diubah, tautan “Buka” = `…/pelanggan/NN`.
- Keranjang pelanggan terisolasi per tab: pelanggan baru di Meja 07 melihat state kosong, tidak melihat order seed `#1025` atau keranjang pelanggan lain; keranjang hanya berisi item yang dipilih.
- Order pelanggan QRIS (Rp 27.500) muncul di Kasir → Verifikasi sebagai “Pesanan Pelanggan” dengan item & total benar; setelah dikonfirmasi pelanggan melihat LUNAS.
- Kasir bisa mengetik nomor meja (diuji `23` dan `05`); transaksi POS tersimpan dengan Meja 05.
- Katalog 29 menu sesuai daftar pemilik (nama & harga dicek satu per satu), 6 kategori + Semua, semua kartu memuat gambar (`naturalWidth > 0`), nama menu lama tidak muncul; halaman Owner Menu memakai kategori baru.

## Hasil checklist

Diverifikasi dengan `npm run build` (TypeScript strict + Vite) dan skrip uji otomatis **Playwright (headless Chrome)** terhadap `npm run dev` — skrip berada di luar repo (folder sementara) dan tidak disertakan sebagai dependensi proyek. Bagian 1–6 di bawah adalah hasil uji sebelum penggantian menu/route; angka lama (98.000/107.800, MN-001..014, `/order`) adalah catatan historis. Hasil terkini ada di bagian “Perbaikan demo terakhir (6 poin)” di atas.

1. **Tanpa error console, gambar rusak, overflow di 390/1280/1920px — LOLOS.**
   - Build bersih (hanya peringatan ukuran chunk Vite > 500 kB, bukan error).
   - Semua route publik & berperan dimuat di 390, 1280, 1920: `document.scrollWidth <= innerWidth`, tidak ada `<img>` dengan `naturalWidth === 0`, tidak ada `pageerror`/`console.error`.
   - Pengecualian yang disengaja: saat simulasi offline AUTH-06, Chrome mencatat `net::ERR_INTERNET_DISCONNECTED` dari permintaan halaman.
2. **Uji 98.000 / 9.800 / 107.800 & KPI Owner — LOLOS.**
   - Angka tampil benar di dialog produk (desktop & bottom sheet 390), keranjang desktop, sheet keranjang mobile, panel QRIS, dan struk.
   - KPI Omzet Bersih Owner sama dengan jumlah `total` transaksi `lunas` hari ini (dicek otomatis terhadap isi store sebelum & sesudah alur; contoh setelah tambah 1 order Rp 107.800: Rp 1.298.000 dari 23 transaksi).
3. **Alur penuh 4 tab + toggle habis — LOLOS.**
   - Satu browser context, 4 halaman: Pelanggan (QRIS) → Kasir konfirmasi → KDS DITERIMA → DIPROSES → SELESAI → arsip; status Pelanggan berpindah Diterima Dapur → Dimasak → Siap Diantar; KPI Owner ikut berubah.
   - Varian tunai (Bayar di Kasir) diuji: bantuan meja, tolak dengan alasan, bayar ulang QRIS, konfirmasi.
   - Toggle HABIS di Owner langsung mengunci kartu di Pelanggan dan Kasir (dicek di kedua tab), lalu dipulihkan.
   - POS Kasir: tunai Rp 83.600 (PB1 7.600) + QRIS Rp 41.800; stok berkurang 2; tiket KDS dibuat; struk & cetak ulang terpicu.
4. **T1, T2, T4, T5 — LOLOS.**
   - T1: footer sticky terlihat di viewport 1280×860 (bawah tombol 814px) dan 390×844 (bawah 832px); tombol disabled sebelum opsi wajib; total tombol = Rp 107.800.
   - T2: teks & spinner verifikasi tampil saat login (form tidak pernah kosong bergalat) untuk Kasir, Dapur, Owner.
   - T4: badge DITERIMA/DIPROSES/SELESAI, peringatan “WAKTU MELEBIHI BATAS 10 MENIT - PRIORITASKAN” pada tiket seed, undo toast 5 detik, “Selesaikan Semua” memindahkan semua tiket aktif lalu undo mengembalikan jumlah semula (4 DITERIMA + 1 DIPROSES).
   - T5: banner merah latar `#FFDAD6`, status gateway, jumlah tiket terlindungi; tiket tetap diproses saat offline; “Sambungkan Kembali” → banner hijau → hilang otomatis setelah ±5 detik.
5. **CSV terunduh, cetak struk & PDF — LOLOS dengan catatan.**
   - CSV Owner (23 baris, BOM UTF-8, memuat PB1 & order baru) dan CSV Riwayat Kasir (BOM, QRIS) terunduh.
   - Cetak struk POS, cetak ulang struk dari drawer rincian (lewat pratinjau), Cetak Rekap Shift, dan tombol **Cetak / Simpan PDF** Owner memanggil dialog cetak (dihitung lewat pembungkusan `window.print` di iframe cetak).
   - **Belum diverifikasi visual**: tata letak kertas/PDF akhir (lebar 80 mm struk, kop laporan, tanpa sidebar) belum dilihat sebagai PDF jadi — cek sekali saat demo.
6. **Perbandingan Figma — lihat bagian berikut.** Belum ada perbandingan piksel-per-piksel terhadap frame Figma.

## Perbandingan dengan Figma / wireframe

Acuan visual yang tersedia di repo: `img/AUTH.png`, `img/KSR.png`, `img/KDS.png`, `img/OWN.png`, `img/PLG.png` (wireframe grayscale gabungan per modul) dan `Prompt_KASIRKU_sesuai_Figma.md`. **Frame Figma individual (AUTH-xx, KSR-xx, KDS-xx, OWN-xx, PLG-xx) belum dibandingkan satu per satu**, jadi tabel ini menyatakan status per modul dan tidak mengklaim kesamaan piksel.

| Area / frame | Status | Sudah dibuat | Berbeda (alasan) | Belum |
|---|---|---|---|---|
| AUTH-01, 04, 05, 06, 07, 08, 09 | Sudah dibuat (mengacu prompt + wireframe AUTH) | Kartu login 448px, logo, field show/hide, tombol verifikasi, error per field, banner salah + hitungan percobaan, modal keluar, error koneksi 3 langkah, modal sesi berakhir, 404, 500 | Ditambah blok **Akses Cepat Demo** [TANPA DESAIN], toast, halaman `/500` demo, penanda sesi lewat hash untuk “Buka di Tab Baru” | Perbandingan visual per frame AUTH-xx dengan Figma |
| AUTH-02, AUTH-03 | Sudah dibuat | Dialog keluar dengan peringatan keranjang; redirect per peran | Dialog keluar memakai Modal global, bukan frame terpisah | — |
| KSR-01, 02, 03, 04, 10, 24, 25 | Sudah dibuat | Grid 3 kolom, kartu foto + badge terpilih/HABIS, panel PESANAN BARU, stepper, edit/catatan, ringkasan, uang diterima + pilih cepat, F2/Esc/F9, modal sukses, struk | State loading/gagal/offline/gagal-simpan diberi pemicu query/browser [TANPA DESAIN]; pencarian nihil memakai empty state rancangan sendiri | Perbandingan visual per frame |
| KSR-05 s.d. 09, 17, 19 s.d. 22 | Sudah dibuat | Empty, skeleton, gagal + retry, offline + Cetak Tiket Darurat, gagal simpan dengan keranjang aman; tab metode; filter saluran [TANPA DESAIN] | Sebagian state hanya bisa dipicu via `?state=` atau kondisi browser | — |
| KSR-11 s.d. 16, 26 | Sudah dibuat | Antrean 3 kolom, badge jumlah, bebunyian notifikasi (WebAudio), refresh, banner >5 menit, timer kartu, konfirmasi/tolak, panel “Baru Saja Dikonfirmasi”, tab Panggilan Bantuan [TANPA DESAIN] | — | Bunyi notifikasi belum diverifikasi secara audible di headless |
| KSR-18, 23 | Sudah dibuat | KPI, tab, pencarian, tabel, pagination, drawer rincian, cetak ulang, rekap shift | — | — |
| KDS-01 s.d. 05, 08 | Sudah dibuat | Header, 3/4 KPI, filter stasiun, 3 kolom, kartu dengan badge & catatan, tombol ≥48px, centang “Sudah Matang”, hotkey F1–F9/Space, “Selesaikan Semua” + konfirmasi + undo, state kosong | KPI ringkas mengikuti data seed & aturan prompt; tampilan belum dicocokkan per piksel | Perbandingan visual |
| KDS-06, 07 (T5) | Sudah dibuat | Banner merah, gateway, offline cache, proses tetap jalan, tombol Sambungkan Kembali + spinner + banner hijau auto-close 5 dtk | — | — |
| OWN-01 s.d. 09 (Kelola Menu) | Sudah dibuat | 4 KPI, tab kategori, pencarian, filter status/stasiun, tabel 7/halaman, toggle TERSEDIA/HABIS, edit/duplikat/hapus (arsipkan disarankan), stok cepat, modal menu, T6, impor/ekspor CSV, validasi SKU & margin | Modal menu & tabel memakai desain sistem KASIRKU, bukan gambar Figma; state `?state=` untuk skeleton/kosong/gagal/nihil | Perbandingan visual per frame OWN |
| OWN-10 s.d. 17 (Laporan) | Sudah dibuat | 4 KPI + pembanding (hanya bila ada data), tren per jam, donut metode, bar saluran, 5 hidangan terlaris, jam tersibuk/meja teraktif, filter preset/shift/saluran, kalender 2 bulan maks 90 hari, modal rekap + selisih kas, ekspor PDF/CSV dengan opsi | Beberapa teks & istilah (“Omzet Bersih” = jumlah total transaksi lunas termasuk PB1) dirumuskan di README; grafik memakai recharts | Hasil PDF belum dicek visual |
| OWN-18 s.d. 25 (Pegawai) | Sudah dibuat | 4 kartu, tab peran, pencarian, filter shift/status, tabel, PIN tersamar + reveal 6 dtk, tambah/edit pegawai, ID otomatis, Acak PIN, template hak akses, validasi PIN duplikat + saran, bekukan/hapus, proteksi akun owner | — | Perbandingan visual |
| PLG-01 s.d. 04, 07, 08 | Sudah dibuat | Header desktop + KIOSK, hero marun satu-satunya, pencarian + filter rasa, pill kategori berjumlah, Signature Terlaris, katalog horizontal, panel keranjang sticky, mobile 390 dengan bottom nav Menu/Cari/Pesanan/Tagihan + bar keranjang, state habis & pencarian nihil | Ilustrasi hero memakai foto/ikon rancangan sendiri; kartu memakai foto lokal | Perbandingan visual per frame PLG |
| PLG-05, 06 (T1) | Sudah dibuat | Modal desktop / bottom sheet 390, grup wajib/opsional, catatan 0/100, jumlah porsi, rincian kalkulasi, format tiket dapur, footer sticky | — | — |
| PLG-09 s.d. 16 | Sudah dibuat | Keranjang desktop/sheet mobile, ubah racikan, hapus, rekomendasi, estimasi masak, pilih metode, QRIS Dinamis (timer 15:00, QR, unduh `.svg`, cetak, kedaluwarsa → Buat Kode QR Baru, simulasi bayar), status live, tolak & bayar ulang, bon (Simpan Struk `.txt`, WhatsApp, Cetak) | “Harga belum termasuk PB1” dipakai konsisten; catatan bahwa harga menu belum termasuk pajak tampil di footer | — |
| [TANPA DESAIN] | Sudah dibuat | Demo Dock, Akses Cepat Demo, tab Panggilan Bantuan, filter saluran, stok cepat, Log Aktivitas (drawer di Owner Laporan), halaman Bantuan Kasir, state query | Bukan bagian Figma | — |

## Batasan & hal yang belum diverifikasi

- **Figma**: belum ada perbandingan piksel per frame; acuan yang benar-benar dibaca adalah wireframe lokal `img/*.png` + naskah prompt.
- **Cetak/PDF**: pemicu `window.print` terverifikasi otomatis; hasil cetak fisik/PDF belum ditinjau visual.
- **Audio**: bel ganda KDS dan bel notifikasi verifikasi belum didengar langsung di pengujian headless (kode Web Audio ada; browser butuh interaksi pengguna dulu untuk mengizinkan audio).
- **Browser**: pengujian otomatis hanya di Chrome (Windows). Firefox/Safari belum diuji.
- **Skala data**: store JSON di `localStorage`; belum diuji untuk ratusan menu/transaksi atau unggahan foto besar (foto menu memakai URL/preset, bukan unggah berkas). Jika `localStorage` penuh, muncul toast error dan perubahan tidak disimpan.
- **Keamanan**: seluruh autentikasi bersifat demo di sisi klien (kredensial ada di seed). Jangan gunakan sebagai sistem produksi tanpa backend.
- **Deploy statis**: memakai `BrowserRouter`, jadi host statis perlu fallback SPA ke `index.html`; untuk demo lokal gunakan `npm run dev` atau `npm run preview`.

## Struktur singkat

```
src/
  App.tsx                 router, guard peran, AuthWatcher, ErrorBoundary
  main.tsx
  index.css               token & komponen dasar (btn, card, input, badge, …)
  lib/                    types, format (PB1, margin, rupiah, WIB), store (+BroadcastChannel), auth, print, files, hooks, toast, sound
  data/seed.ts            seed harian (pegawai, menu, transaksi, KDS, bantuan, log)
  components/             Shell (sidebar, logout, jam), DemoDock, Modal/Sheet, Receipt, Toaster, FoodImage, Logo
  pages/                  Login, Customer, KasirTransaksi, KasirVerifikasi, KasirRiwayat, Kds, OwnerMenu, OwnerLaporan, OwnerPegawai, OwnerQr, Errors
public/food/              foto menu lokal + fallback.svg
img/                      wireframe acuan (AUTH, KSR, KDS, OWN, PLG)
```
