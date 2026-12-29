### PERAN DAN TUJUAN
Bertindaklah sebagai Principal UI/UX Designer, Senior Product Architect, dan Staff Full-Stack Engineer. Bangun aplikasi web **KASIRKU** yang fungsional, responsif, dan siap didemokan kepada dosen penguji (bukan mockup statis).

KASIRKU = Self-Order QR Meja + Kasir/POS + Kitchen Display System (KDS) + Portal Owner untuk **Kedai Kuah Kuwi Surabaya**, usaha made by order milik **Kedai Kuah Kuwi**, Perumahan IKIP, Jl. Gunung Anyar Indah Gg. II B A No. 30, Gunung Anyar, Surabaya. Buka **Senin–Sabtu 11.00–20.00 WIB**, puncak 11.00–15.00.

Masalah yang diselesaikan: (1) antrean kasir dan meja kosong lama, (2) pesanan dapur terselip, (3) stok porsi tidak terkontrol, (4) data terpencar, (5) temuan usability T1, T2, T4, T5.

### 0. ACUAN DESAIN DAN CARA KERJA
Figma: https://www.figma.com/design/RJL68bJR0mA2SkMs6LwH5n/KASIRKU-Wireframe--Balsamiq-style-?node-id=67-7 (halaman "desain acuan").
- Jika bisa membaca Figma, buka tiap frame yang disebut (AUTH-xx, KSR-xx, KDS-xx, OWN-xx, PLG-xx) sebelum membuat layarnya. Jika tidak bisa, **minta saya mengunggah screenshot frame per modul**; jangan menebak tata letak.
- Urutan prioritas jika bertentangan: (1) aturan data, hitungan, dan bisnis di prompt ini, (2) perbaikan T1/T2/T4/T5, (3) tata letak, komponen, dan gaya Figma, (4) teks contoh Figma.
- Abaikan data contoh Figma yang lama: alamat Ketabang Kali/Genteng/Gubeng, owner "Budi Santoso/Pak Budi", nama staf lain, jam 07.00–23.00, tanggal statis 04 Nov 2026, dan harga atau angka omzet statis.
- Bertanda **[TANPA DESAIN]** = tidak ada frame; rancang dengan design system yang sama.
- **Kerjakan bertahap.** Selesaikan dan uji satu tahap sebelum lanjut: (1) design system + store + seed data, (2) Auth, (3) Kasir, (4) KDS, (5) Pelanggan, (6) Owner, (7) sinkronisasi, state error, demo dock, checklist.

### 1. ARSITEKTUR
- React 18 + TypeScript + Vite + Tailwind CSS + lucide-react (strokeWidth 1.75) + recharts + qrcode.react. Tanpa backend.
- Satu store (menu, stok, keranjang, transaksi, antrean verifikasi, tiket KDS, panggilan bantuan, pegawai, log) disimpan di localStorage, sinkron antar-tab lewat BroadcastChannel('kasirku_kuahkuwi_sync') dengan fallback event storage.
- Routing: /login, /order/:tableId (default 07; Meja 01–12), /kasir/transaksi, /kasir/verifikasi, /kasir/riwayat, /kds, /owner/menu, /owner/laporan, /owner/pegawai, 404, halaman error 500.
- Route dijaga sesuai peran. Sesi berakhir setelah 60 menit tidak aktif.
- Rp format id-ID tanpa desimal. **pb1 = Math.round(subtotal × 0,10); total = subtotal + pb1** di semua layar. Jangan tulis "sudah termasuk PB1"; harga menu belum termasuk pajak.
- Margin = round((harga − HPP) / harga × 100). Waktu WIB, live.

### 2. DESIGN SYSTEM (IKUT FIGMA)
**Font:** Plus Jakarta Sans (judul, nama menu, isi, tombol) dan **Space Grotesk** (harga, badge, pill, kode order, label meta, jam). Angka tabular-nums. Ukuran utama 11–16px; judul halaman Owner 28px; total kasir 28px; KPI 32px. Ukuran 10px hanya untuk badge kecil.

**Warna:**
- Primer #85101F; primer gelap #600010 (judul "PESANAN BARU", tombol Konfirmasi); hover #6B0C18
- Latar #FCF9F8; kartu #FFFFFF; panel #F6F3F2, #F0EDED, #F0EDEC; #EAE7E7, #E4E2E1
- Teks #1B1C1B; sekunder #584140; teks bantu #6E5655 (pengganti #8C7170 demi kontras)
- Border #DFBFBE dan #F0EDEC
- Proses #904D00, aksen oranye #FE932C, soft #FFDCC3
- Sukses #00682E, gelap #003413 / #005323, soft #DCFCE7
- Error #BA1A1A / #93000A, soft #FFDAD6 / #FFDAD8

**Radius:** pill 9999; kartu dan tombol 12 atau 8; badge 4–6; modal dan panel besar 16. Bayangan tipis.
**Logo:** wordmark "Kuah Kuwi" dua baris, serif tebal merah marun, seperti di Figma (SVG orisinal).
**Larangan:** gradasi ungu/biru, glassmorphism, emoji sebagai ikon (termasuk emoji di chip kategori Figma), ikon navigasi tanpa label, lorem ipsum, animasi bounce. Satu gradasi marun hanya di hero Pelanggan sesuai Figma.
**Aksesibilitas:** WCAG 2.2 AA; status selalu warna + ikon + teks; focus ring jelas.
**Ukuran:** desain desktop 1920px, harus utuh tanpa scroll horizontal di 1280–1920px; Pelanggan juga 390px.
**Foto:** foto kuliner hangat, rasio 4:3 atau 1:1, fallback SVG bermerek bila gagal.

### 3. DATA (SATU SUMBER KEBENARAN)
**Pegawai** (username / password / PIN 6 digit, tampil tersamar):
1. STF-001 Pemilik Kedai, Owner, owner / kuahkuwi123 / 481210
2. STF-002 Sari Handayani, Kasir, kasir / kasir123 / 593702
3. STF-003 Raka Pratama, Dapur (Wok & Kuah), dapur / dapur123 / 264808
4. STF-004 Dimas Saputra, Dapur (Mie & Fryer), dapur2 / dapur123 / 735119
5. STF-005 Nadia Rahma, Produksi & Bar, produksi / prod123 / 916424

**Menu** (SKU | nama | kategori | stasiun | harga | HPP | stok):
- MN-001 | Mie Sapi Kuah Rawon | Mie Kuah & Wok | Wok & Kuah | 38.000 | 18.500 | 25 | Best Seller #1
- MN-002 | Mie Jebew Surabaya | Mie Pedas Jebew | Mie & Chili | 26.000 | 11.000 | 30 | Pedas Nampol
- MN-003 | Rawon Buntut Kuwi | Mie Kuah & Wok | Wok & Kuah | 48.000 | 24.000 | 0 (Habis)
- MN-004 | Gyoza Goreng Crispy (5 pcs) | Camilan & Dimsum | Fryer | 18.000 | 7.500 | 22
- MN-005 | Bakso Goreng Renyah (3 pcs) | Camilan & Dimsum | Fryer | 15.000 | 6.000 | 15
- MN-006 | Es Sinom Legi Surabaya | Minuman Segar | Bar | 12.000 | 3.500 | 35
- MN-007 | Es Badak Sarsaparilla | Minuman Segar | Bar | 16.000 | 8.000 | 0 (Habis)
- MN-008 | Bakmi Original Kuwi | Mie Kuah & Wok | Mie & Chili | 18.000 | 8.000 | 28
- MN-009 | Gyoza Kuah Keju | Camilan & Dimsum | Wok & Kuah | 20.000 | 9.000 | 18
- MN-010 | Cireng Kuah Keju | Camilan & Dimsum | Fryer | 18.000 | 7.000 | 20
- MN-011 | Jasmine Tea Dingin | Minuman Segar | Bar | 6.000 | 1.800 | 40
- MN-012 | Lemon Tea Dingin | Minuman Segar | Bar | 8.000 | 2.500 | 30
- MN-013 | Mie Gurih | Mie Kuah & Wok | Mie & Chili | 11.000 | 5.000 | 25
- MN-014 | Bakmi Polos | Mie Kuah & Wok | Mie & Chili | 10.000 | 4.500 | 25
Catatan: HPP dan stok MN-013 dan MN-014 adalah angka asumsi; ganti dengan angka asli dari pemilik kedai.
Jumlah per kategori dan KPI menu dihitung dari data, bukan disalin dari Figma (28, 12, dst.). Tambahan uji T6: MN-029 Kwetiau Sapi Siram Gurih, 32.000, HPP 16.000, Wok & Kuah.

**Modifier**
- Mie Sapi Rawon (wajib): Karakter Kuah (Rawon Kuwi Asli +0 / Rawon Bening Segar +0); Pedas (Lv 0 +0 / Lv 1 +0 / Lv 3 +2.000 / Lv 5 +4.000). Topping: Telur Asin Masir +6.000, Daging Sengkel +14.000, Kerupuk Kaleng Putih 2 pcs +3.000.
- Mie Jebew (wajib): Kuah Pisah / Campur; Pedas Lv 0, 1, 3, 5 (+0, +0, +2.000, +4.000). Topping: Pangsit Renyah +4.000, Ayam Cincang +6.000.
- Kasir (KSR-03) menambah chip preferensi: Tanpa Daun Bawang, Ekstra Kuah Gurih, Tanpa Bawang Goreng.
- Minuman: Es Normal / Sedikit Es / Hangat. Catatan dapur maks 100 karakter.
- Uji hitungan: 2 × Rawon Lv 3 + Telur Asin + Kerupuk = 2 × 49.000 = 98.000; PB1 9.800; total 107.800.

**Seed operasional** (timer berjalan dari nilai awal)
- Antrean verifikasi: Meja 07 (06:12) Mie Jebew Lv 3 + Gyoza Crispy + Lemon Tea = 59.400; Meja 03 (02:40) Gyoza Crispy + Jasmine = 26.400; Meja 12 (01:05) 2× Cireng + Lemon Tea = 48.400.
- KDS Diterima: Meja 07 (pesanan lain, QRIS lunas) Mie Jebew Lv 3 Kuah Pisah + Gyoza + Jasmine = 57.200; Kasir #1 Bungkus Tunai Cireng + Lemon Tea = 28.600.
- KDS Diproses: Meja 03 (11:20) Gyoza + Jasmine, catatan "saus cabai dipisah".
- KDS Selesai: Meja 05, Meja 02, Meja 08 (pakai menu katalog).
- Riwayat: 18–24 transaksi hari ini, 11.00–19.00, memuncak 11.30–14.30, campur Tunai/QRIS dan saluran Self-Order, Kasir, Bungkus. Semua KPI dan grafik dihitung dari transaksi ini.

### 4. MODUL AUTH (AUTH-01 s.d. 09)
- AUTH-01: kartu tengah 448px, logo, "Masuk ke KASIRKU", "Sistem Operasional Kasir, Dapur & Owner", Username Pegawai, Kata Sandi (show/hide), tombol "MASUK KE SISTEM", chip "Role yang didukung: Kasir, Dapur, Owner".
- **T2:** kredensial valid → tombol "MEMVERIFIKASI SESI..." + spinner, input readOnly, teks "Menghubungkan ke server autentikasi Kedai Kuah Kuwi...", ~650ms, lalu ke workspace peran (AUTH-03). Jangan tampilkan form kosong bergalat.
- AUTH-04 kolom kosong: "Username tidak boleh kosong", "Kata sandi wajib diisi", bantuan hubungi pemilik kedai.
- AUTH-05 salah: banner merah, username dipertahankan, sandi dikosongkan, "Percobaan ke-N dari 5".
- AUTH-02 dialog keluar (Batal / Ya, Keluar; peringatan keranjang dikosongkan). AUTH-06 gagal koneksi (3 langkah cek + Hubungkan Ulang). AUTH-07 modal sesi berakhir + Masuk Kembali. AUTH-08 404 (Kembali ke Sebelumnya, Beranda Peran Saya). AUTH-09 error 500 (rincian teknis, Muat Ulang, Hubungi Teknisi).
- [TANPA DESAIN] blok "Akses Cepat Demo": Masuk Kasir, Masuk Dapur, Masuk Owner; memakai loading yang sama.

### 5. MODUL KASIR
Shell: sidebar 220px (logo, Sari Handayani + shift, Transaksi, Verifikasi dengan badge, Riwayat, Keluar), header "KASIRKU POS SYSTEM", pill outlet "Gunung Anyar, Surabaya", tanggal & jam WIB, status Online.

**Transaksi (KSR-01, 02, 04, 25)**
- Kiri: pencarian (hint F2, Esc), penghitung "N Tersedia", pill kategori, grid 3 kolom kartu foto. Klik = tambah 1; kartu terpilih berborder marun + badge "1x Ditambahkan" dan level pedas; habis = disabled + badge HABIS. Footer petunjuk dan legenda Dipilih/Tersedia.
- Kanan "PESANAN BARU": Kosongkan, info Pesanan Onsite + nomor #T-xxxx, pilihan Dine-In (nomor meja) / Bungkus, item dengan stepper, chip modifier, Edit, + Catatan.
- Ringkasan: Subtotal, PB1 10%, TOTAL, KEMBALIAN, "UANG YANG DITERIMA", Pilih Cepat (Uang Pas, 50.000, 100.000), Tunai/QRIS, "SIMPAN PESANAN" F9.
- Uang kurang atau keranjang kosong → tombol disabled dengan alasan.
- KSR-02 sukses: stok berkurang, transaksi tercatat, tiket masuk KDS Diterima, toast "Terkirim ke Dapur", struk (KSR-24, window.print).
- KSR-03 modal catatan/preferensi item. KSR-10 dialog kosongkan (daftar item + total; Enter/Esc).
- State: KSR-05 pencarian nihil + rekomendasi; 06 skeleton; 07 gagal muat + Muat Ulang; 08 offline (menu dari cache, QRIS dan kirim dapur dinonaktifkan, Cetak Tiket Darurat); 09 gagal simpan, keranjang tetap aman, retry.

**Verifikasi (KSR-11 s.d. 17, 26)**
- Header "ANTREAN VERIFIKASI QRIS", badge jumlah, Bunyi Notifikasi (default aktif), Refresh Data.
- Banner jika ada yang menunggu > 5 menit; kartu tersebut berheader merah dengan timer.
- Grid 3 kartu: meja, nomor order, jam masuk, rincian + modifier, total QRIS besar, Tolak / Konfirmasi.
- Tab Semua / Khusus QRIS / Tunai Kasir (KSR-17).
- KSR-12 dialog konfirmasi: nominal, waktu tunggu, item, "Ya, Konfirmasi & Kirim Dapur" (Enter; Esc batal). Hasil: tiket ke KDS, status pelanggan "Diterima Dapur", panel "Baru Saja Dikonfirmasi".
- KSR-13 tolak: alasan wajib (mutasi belum masuk; nominal tidak sesuai; menu habis; dibatalkan pelanggan; lainnya), pesan untuk pelanggan 0/120 + chip saran. Pelanggan melihat status Ditolak + bayar ulang / bayar di kasir.
- State: 14 kosong, 15 loading, 16 offline (protokol cek manual, konfirmasi manual, beralih ke tunai).
- [TANPA DESAIN] tab Panggilan Bantuan Meja dengan "Tandai Ditangani".

**Riwayat (KSR-18 s.d. 24)**
- KPI Total Pemasukan, Tunai, QRIS (nominal, %, jumlah); tab Semua/Tunai/QRIS; pencarian; tabel Jam, ID, Asal/Meja, Metode, Status, Total, Lihat Struk; pagination; Cetak Rekap Shift.
- KSR-23 drawer rincian: metadata meja, kasir, kanal, ID transaksi bank, item + modifier, kalkulasi, Cetak Ulang Struk. KSR-24 struk (alamat Gunung Anyar, WiFi KuahKuwi_Guest, "Matur Nuwun Sanget!").
- State: 19 filter QRIS aktif + Export + Reset; 20 kosong; 21 skeleton; 22 gagal muat + retry.
- [TANPA DESAIN] filter saluran Self-Order QR / Kasir Onsite / Bungkus.

Shortcut: F2 cari, Esc bersihkan/tutup, F9 simpan.

### 6. MODUL KDS (KDS-01 s.d. 08), LIGHT MODE
- Header: logo, "KASIRKU - DAPUR (KDS)", Antrean Aktif, status Online/TERPUTUS, jam WIB, Keluar.
- 3 KPI: Pesanan Aktif (baru, masak), Pesanan Diproses (meja), Selesai Siap Saji; tombol filter Semua Stasiun (Wok & Kuah, Mie & Chili, Fryer, Bar) dan refresh.
- 3 kolom: DITERIMA (Perlu Dimasak Segera), DIPROSES (Sedang Diolah/Di Wok), SELESAI (Siap Diantar Waiter), masing-masing dengan badge jumlah.
- Kartu: chip meja/KASIR #1, dine-in atau bungkus, status bayar, item dengan qty, chip modifier kontras, catatan pelanggan di kotak krem-oranye. Tombol minimal 48px.
- **T4:** tiap kartu berbadge DITERIMA / DIPROSES / SELESAI. Tombol: "Mulai Diproses" (F1, F2, ...) → "Tandai Selesai" (Space, tiket terlama) → "Selesai Diantar (Arsipkan)". Toast "Meja 07 dipindahkan ke kolom DIPROSES" + Batalkan 5 detik. Tombol "Selesaikan Semua" (KDS-03) pakai konfirmasi.
- Di DIPROSES tiap item punya centang "Sudah Matang" yang tersinkron ke Pelanggan.
- Timer ≥ 10:00 → "WAKTU MELEBIHI BATAS 10 MENIT - PRIORITASKAN".
- **T5 (KDS-06/07):** saat putus, tiket tetap tampil dan bisa diproses; banner #FFDAD6 "KONEKSI TERPUTUS — MENCARI SINYAL POS (PERCOBAAN KE-N)", status gateway, "Offline Cache: N Tiket Terlindungi", tombol utama "Sambungkan Kembali". Klik → spinner ~800ms → banner hijau "KONEKSI KEMBALI NORMAL • SINKRON SUKSES", ping, jumlah tiket, tutup otomatis 5 detik dan tombol ×.
- State: KDS-04 kosong (Uji Notifikasi Bunyi, Buka Riwayat Masakan), KDS-05 loading (hanya saat muat awal).
- Suara bel ganda saat tiket baru (Web Audio), bisa dimatikan. Tombol demo Putus Koneksi ada di Demo Dock.

### 7. MODUL PELANGGAN (PLG-01 s.d. 16, desktop dan 390px)
- Header desktop: logo + KIOSK, pill "MEJA 07 (DINE-IN)", tab Katalog Menu / Status Pesanan / Bantuan Kasir, Panggil Pelayan, Tagihan Meja.
- Mobile: header ringkas, kartu meja, bottom nav **Menu / Cari / Pesanan / Tagihan**, bar keranjang di atas nav; Bantuan lewat ikon lonceng.
- PLG-01: hero marun "Sugeng Rawuh di Kedai Kuah Kuwi Surabaya!" + "Lihat Menu Andalan"; pencarian + Filter Rasa; pill kategori berjumlah; "Signature Terlaris" (3 kartu) lalu katalog (kartu horizontal). Desktop: panel Keranjang sticky kanan. Kosong → "Lanjut ke Pembayaran (Rp 0)" disabled + "Pilih minimal 1 menu untuk melanjutkan ke dapur".
- PLG-02 kategori sticky; 03 pencarian aktif + pencarian populer; 04 nihil + rekomendasi; 07 badge "N di Keranjang" pada kartu; 08 stok habis (banner info, "Hanya Tampilkan Yang Tersedia", kartu abu-abu, tombol disabled, saran alternatif).
- PLG-05/06 modal (desktop) atau bottom sheet (390px): header foto + SKU + harga dasar; "1. Pilih Karakter Kuah" [WAJIB]; "2. Tingkat Kepedasan Cabai Rawit" [WAJIB]; "3. Topping Tambahan" [OPSIONAL]; "4. Catatan Khusus Dapur" 0/100. Kolom kanan: Jumlah Porsi, Rincian Kalkulasi, Format Tiket Dapur, total.
- **T1:** footer sticky; tombol "Masukkan N Porsi ke Keranjang — Rp X" selalu terlihat sejak dibuka, disabled dengan petunjuk sampai opsi wajib lengkap, lalu aktif.
- PLG-09 keranjang: item dengan "Ubah Racikan", stepper, hapus; catatan meja; 2 rekomendasi pelengkap; Butuh Pisah Bon?; Ringkasan Pembayaran (Subtotal, PB1, Layanan GRATIS, Total); estimasi masak dari jumlah tiket KDS. PLG-10 dialog hapus. PLG-11 keranjang kosong.
- PLG-12 pilih metode (stepper Keranjang → Pilih Pembayaran → Konfirmasi & Masak): **QRIS Dinamis** atau **Bayar di Kasir (Tunai/EDC)**. Keduanya masuk antrean kasir; jangan tulis "otomatis langsung dimasak".
- PLG-13 QRIS: timer 15:00, QR SVG merchant KEDAI KUAH KUWI SBY, nomor order, nominal sama dengan keranjang, Unduh/Cetak, 3 langkah, "Menunggu Sinyal Pembayaran Bank...", Ubah ke Bayar di Kasir, Panggil Bantuan; kedaluwarsa → Buat Kode QR Baru. Tombol "[Demo] Simulasikan Pembayaran Berhasil".
- PLG-14 terkirim: nomor tiket, estimasi, status "Menunggu Verifikasi Kasir", rincian, Pantau Status, Lihat Struk, Pesan Menu Tambahan.
- PLG-15 status live: stepper Menunggu Verifikasi → Diterima Dapur → Dimasak → Siap Diantar; progres per stasiun dengan centang dari KDS; Panggil Waiter, + Tambah Pesanan, Lihat Struk. Status Ditolak bila kasir menolak.
- PLG-16 sheet bon: rincian, PB1, total, status lunas/belum, Simpan Struk, Kirim ke WhatsApp (tautan wa.me), Cetak.
- [TANPA DESAIN] halaman Bantuan Kasir: Sendok/Garpu, Kuah Tambahan, Pisah Bon, Bantuan Pembayaran, Panggil Pelayan + catatan; status Terkirim → Sedang Ditangani.
- State: stok habis saat masih di keranjang → peringatan dan blok checkout; gagal kirim → coba lagi.

### 8. MODUL OWNER
Shell: sidebar (Kelola Menu, Laporan & Rekap Keuangan, Kelola Pegawai & Staf, info sinkron, Keluar), header "Portal Owner & Manajemen", tanggal, Online, "Pemilik Kedai, Owner".

**Kelola Menu (OWN-01 s.d. 09)**
- Ekspor CSV, + Tambah Menu Baru; 4 KPI (Total, Tersedia, Habis, Kategori); tab kategori, pencarian, filter status dan stasiun; tabel: foto/nama/SKU, kategori, stasiun, harga, HPP, margin, toggle TERSEDIA/HABIS, edit/duplikat/hapus; pagination 7 per halaman. Stok porsi bisa diubah cepat di baris **[TANPA DESAIN]**.
- OWN-02/03 modal: foto, SKU otomatis, nama, kategori, deskripsi (250), HPP, harga, estimasi laba & margin, stasiun (Wok, Kuah, Fryer, Bar), grup modifier, Best Seller, aktifkan di POS & QR. Field stok porsi harian. Tombol kecil "Isi Contoh Cepat (T6)".
- OWN-04 hapus: pilihan "Arsipkan/Nonaktifkan" (disarankan) atau Hapus Permanen; riwayat transaksi tetap.
- OWN-05 kosong (+ impor CSV dan unduh template); 06 skeleton; 07 pencarian nihil + buat menu dari kata kunci; 08 gagal simpan (SKU duplikat, peringatan margin negatif); 09 toast sukses.
- Toggle atau stok 0 langsung mengunci menu di Kasir dan Pelanggan.

**Laporan (OWN-10 s.d. 17)**
- Periode & Unduh Laporan; 4 KPI (Omzet Bersih, Tunai, QRIS, AOV) dengan perbandingan hanya bila datanya ada.
- Grafik tren per jam (recharts, sorotan Jam Puncak 11.00–15.00), ringkasan jam tersibuk dan meja teraktif; donut metode bayar; bar saluran; tabel 5 Hidangan Terlaris.
- OWN-11/11a/11b filter: preset Hari Ini, Kemarin, 7 Hari, Bulan Ini, Kustom; kalender dua bulan (maks 90 hari); Shift 1 11.00–15.00, Shift 2 15.00–20.00; saluran.
- OWN-12 detail rekap: ringkasan per shift, selisih kas, tabel transaksi dengan filter metode, Ekspor CSV.
- OWN-13 ekspor: PDF (cetak ber-kop Kedai Kuah Kuwi, tanpa sidebar) atau CSV UTF-8 BOM untuk Excel; opsi HPP & margin, rincian PB1, nama kasir & shift.
- State: 14 kosong; 15 shimmer (teks "PB1 10%", bukan "PPN 11%"); 16 gagal muat + retry; 17 filter nihil + reset.

**Pegawai (OWN-18 s.d. 25)**
- 4 kartu ringkasan, tab peran, pencarian, filter shift/status; tabel: nama+ID, role, stasiun & shift, PIN tersamar (tombol mata sementara), status, terakhir aktif, aksi.
- OWN-19 tambah: nama, WhatsApp, ID otomatis, role, shift, PIN 6 digit (Acak PIN), hak akses.
- OWN-20 hak akses: Operasional Kasir, Kewenangan Sensitif (diskon maks 10%, void, buka laci), Akses Laporan; template Kasir Standar / Supervisor / Kustom.
- OWN-21 nonaktifkan: Bekukan (disarankan) atau Hapus. OWN-22 toast sukses; 23 gagal (PIN duplikat + saran); 24 pencarian nihil; 25 loading/kosong.
- Log Aktivitas Shift [TANPA DESAIN]: drawer audit dari perubahan menu, stok, verifikasi, transaksi, status KDS.

### 9. DEMO DOCK [TANPA DESAIN]
Pill kecil kiri bawah, bisa diminimalkan: pindah peran (Pelanggan 07, Kasir, KDS, Owner, Login), Buka di Tab Baru, Simulasikan Order QRIS, Putus/Pulih KDS, Reset Data Demo (dengan konfirmasi). Tidak boleh menutupi tombol penting.

### 10. CHECKLIST SELESAI (laporkan hasil tiap butir)
1. Tanpa error console, gambar rusak, atau overflow di 390, 1280, 1920px.
2. Uji 98.000 / 9.800 / 107.800 benar; KPI Owner sama dengan jumlah transaksi.
3. Alur penuh di 4 tab: pelanggan bayar → kasir konfirmasi → KDS Diterima → Diproses → Selesai → status pelanggan dan omzet Owner berubah. Toggle habis di Owner langsung mengunci di Pelanggan dan Kasir.
4. T1, T2, T4, T5 berjalan persis seperti di atas.
5. CSV terunduh, cetak struk dan PDF bersih.
6. Bandingkan tiap layar dengan frame Figma dan tulis daftar: frame, sudah dibuat / berbeda (alasan) / belum. Jangan menyatakan selesai bila ada yang belum dicek.
