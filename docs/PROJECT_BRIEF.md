# PROJECT BRIEF
**WEB GAME DEVELOPMENT: WICARA3D (TERAPI ARTIKULASI & PERNAPASAN)**
**2026/2027**

Disusun oleh :
**[NAMA KAMU/TIM]**
PROJECT MANAGER
**[NAMA UNIVERSITAS/INSTITUSI]**
2026
Versi 1.2

---

## DAFTAR ISI
**BAB I PENDAHULUAN**
1.1. Latar Belakang
1.2. Maksud dan Tujuan

**BAB II RUANG LINGKUP DAN KEBUTUHAN FUNGSIONAL**
2.1. Ruang Lingkup Pengembangan
2.2. Kebutuhan Fungsional

**BAB III SPESIFIKASI TEKNIS & ARSITEKTUR**
3.1. Teknologi yang Digunakan
3.2. Skema Penyimpanan Data (Local Cache JSON)
3.3. Pembagian Peran Tim (Jobdesk)
3.4. Struktur Repositori & Direktori (GitHub)

**BAB IV STRUKTUR HALAMAN & DESAIN**
4.1. Sitemap
4.2. Blueprint dan Alur Sistem Aplikasi
4.3. Rincian Konten Halaman

---

## BAB I
## PENDAHULUAN

### 1.1. Latar Belakang
Pengembangan Web Game **Wicara3D** dilatarbelakangi oleh kebutuhan inovasi dalam terapi wicara bagi penyandang disleksia, *speech delay*, maupun pasien pasca-stroke. Metode terapi konvensional seringkali membosankan dan kurang terukur untuk dilakukan secara mandiri di rumah. Oleh karena itu, Wicara3D dirancang sebagai *game* bergenre *infinity run* interaktif berbasis web (tanpa perlu instalasi aplikasi atau *login* yang menyulitkan) yang memanfaatkan kecerdasan buatan (*Edge AI*) untuk memproses vokal dan artikulasi pengguna secara *real-time* langsung dari *browser*.

### 1.2. Maksud dan Tujuan
Pengembangan Web Game Wicara3D memiliki maksud dan tujuan sebagai berikut:
1. Memberikan alternatif terapi wicara dan pernapasan yang menyenangkan melalui mekanik *infinity run* tanpa hambatan akses (*no-login barrier*).
2. Melatih stabilitas pernapasan pengguna melalui mekanik *movement* karakter yang bergerak maju berdasarkan ketahanan suara stabil.
3. Melatih ketepatan artikulasi fonem suku kata (`BU`, `MA`, `PA`, `TI`) melalui mekanik melewati rintangan berbasis validasi kecerdasan buatan (*Edge AI*) dengan eskalasi intensitas bertahap.
4. Menyediakan mekanisme manajemen kelelahan vokal berupa sistem 3 nyawa dengan pemulihan bertahap (*cooldown* 1 jam per nyawa) agar pasien tetap terlindungi dari kelelahan pita suara tanpa memutus akses selama nyawa masih tersedia.
5. Menghasilkan laporan statistik klinis per sesi permainan (berupa PDF) secara otomatis untuk bahan evaluasi terapis atau dokter.

---

## BAB II
## RUANG LINGKUP DAN KEBUTUHAN FUNGSIONAL

### 2.1. Ruang Lingkup Pengembangan
Ruang lingkup pada pengembangan Web Game Wicara3D mencakup pembuatan modul deteksi suara stabil (*Voice Activity Detection*) dan klasifikasi artikulasi 4 suku kata target + kelas *noise* (`bu`, `ma`, `pa`, `ti`, `lainnya`) berbasis *Client-Side/Edge AI*, antarmuka WebGL 3D bergaya *infinity run*, pengelolaan nyawa serta data sesi pada *LocalStorage*, hingga generator laporan PDF klinis per satu sesi permainan.

### 2.2. Kebutuhan Fungsional
Berikut adalah rincian fitur dan fungsionalitas sistem berbasis *client-side*:

| No | Modul/Halaman | Fitur | Deskripsi |
| :--- | :--- | :--- | :--- |
| 1 | Pengecekan State (Sistem) | Autentikasi Lokal & Regenerasi Nyawa | Sistem membaca JSON di *LocalStorage* secara otomatis saat web dibuka untuk memuat sisa nyawa, menghitung pemulihan nyawa berdasarkan selisih waktu (*cooldown* 1 jam/nyawa), *high score*, dan data sesi terakhir tanpa *login*. |
| 2 | Kalibrasi Suara | Kalibrasi Mic | Mini-game awal selama 6 detik (3 detik diam mengukur *noise floor* ruangan + 3 detik bersuara mengukur *baseline* vokal) untuk menyesuaikan sensitivitas VAD. |
| 3 | Main Menu | Akses Bermain & Status Nyawa | Menampilkan status 3 nyawa beserta *timer* pemulihan nyawa berikutnya (jika nyawa < 3), rekor skor tertinggi, tombol mulai *Infinity Run* (aktif selama nyawa > 0), dan akses ke statistik sesi terakhir. |
| 4 | Core Gameplay | Infinity Run, Scoring & Intensitas | 1. **Movement:** Karakter berlari maju tanpa batas (*endless runner*) selama suara pemain stabil.<br>2. **Obstacle & Scoring:** Saat bertemu rintangan, AI meminta pelafalan suku kata (`BU`, `MA`, `PA`, atau `TI`). Jika benar, rintangan dilewati dan **skor bertambah +50 poin**.<br>3. **Eskalasi Intensitas:** Setiap kelipatan **500 poin** (500, 1000, 1500, dst.), rintangan muncul semakin intens. |
| 5 | Visual Feedback | Peringatan & Panduan Mulut | Jika pemain gagal mengucapkan suku kata pada percobaan pertama di sebuah rintangan, sistem menampilkan **peringatan** beserta **ilustrasi/model panduan posisi mulut dan lidah** (nyawa belum berkurang). Jika setelah panduan pemain masih gagal pada rintangan yang sama, **nyawa berkurang 1**. |
| 6 | Dynamic Map *(Opsional)* | Perubahan Tema Lingkungan | *(Fitur opsional sesuai kapasitas pengembangan aset 3D)* Setiap pemain mencapai kelipatan **500 poin**, tema map berubah secara berurutan: **Cerah** (0–499) → **Hujan** (500–999) → **Salju** (1000–1499). Mulai **1500 poin ke atas**, tema map terkunci dan tidak berubah lagi. |
| 7 | Fatigue System | Manajemen 3 Nyawa & Cooldown 1 Jam | Pengguna memiliki maksimal **3 nyawa**. Setiap 1 nyawa yang hilang membutuhkan **1 jam** untuk pulih (total 3 jam dari 0 ke 3 nyawa). Selama nyawa masih tersedia (`> 0`), pemain tetap dapat bermain. Jika nyawa habis (`0`), tombol bermain terkunci sampai minimal 1 nyawa pulih. |
| 8 | Dashboard Statistik | Report Per-Sesi & Generate PDF | Menampilkan grafik durasi napas dan akurasi suku kata yang dikalkulasi **hanya dari 1 sesi permainan** yang baru diselesaikan (saat kalah atau berhenti), lengkap dengan tombol ekspor PDF medis. Data statistik otomatis **di-reset** saat pemain memulai permainan berikutnya. |

---

## BAB III
## SPESIFIKASI TEKNIS & ARSITEKTUR

### 3.1. Teknologi yang Digunakan
| Kategori | Tech Stack |
| :--- | :--- |
| Web Framework & UI | React.js / Next.js (TypeScript) + Tailwind CSS |
| 3D Engine & Assets | Three.js / WebGL + Blender (GLTF/GLB formats) |
| Audio Input API | Web Audio API (`AudioWorklet` + VAD RMS/ZCR) |
| AI / ML Client-Side | TensorFlow.js (Compact 2D CNN Log-Mel Spectrogram) |
| Database / Storage | LocalStorage (Client-only JSON) |
| PDF Generator | jsPDF + html2canvas |

### 3.2. Skema Penyimpanan Data (Local Cache JSON)
Data lokal dipisahkan menjadi dua bagian utama: **state persisten** (`user_state` untuk nyawa, *cooldown* 1 jam per nyawa, dan *high score*) serta **statistik sesi tunggal** (`current_session_statistics` yang merekam 1 permainan terakhir dan otomatis di-reset ketika permainan baru dimulai):

```json
{
  "user_state": {
    "current_lives": 2,
    "max_lives": 3,
    "life_cooldown_seconds": 3600,
    "last_life_regen_timestamp": "2026-11-27T10:00:00Z",
    "high_score": 1250
  },
  "current_session_statistics": {
    "session_id": "2026-11-27T10:15:00Z",
    "end_reason": "game_over",
    "final_score": 650,
    "obstacles_cleared": 13,
    "play_time_seconds": 215,
    "max_breath_duration_seconds": 7.4,
    "average_breath_duration_seconds": 4.2,
    "breath_segments_seconds": [3.1, 5.2, 7.4, 4.0, 2.8],
    "phoneme_accuracy": {
      "bu": { "attempts": 4, "success": 4 },
      "ma": { "attempts": 3, "success": 3 },
      "pa": { "attempts": 5, "success": 3 },
      "ti": { "attempts": 4, "success": 3 }
    }
  }
}
```

### 3.3. Pembagian Peran Tim (Jobdesk - 5 Anggota)
1. **AI/ML Specialist (Edge AI & Audio Processing):** *(Status: Selesai)* Melatih model klasifikasi 4 suku kata target + kelas *noise* (`bu`, `ma`, `pa`, `ti`, `lainnya`) dan modul deteksi suara stabil (VAD), serta mengonversinya ke format `TensorFlow.js` agar berjalan instan tanpa server di *browser*.
2. **3D Game Specialist (WebGL Assets):** Mendesain lintasan modular *infinity run* (*infinite track*), karakter utama beserta animasi lari/diam, rintangan, aset panduan anatomi mulut (ilustrasi atau model 3D), serta *(opsional)* variasi tema lingkungan Cerah, Hujan, dan Salju dalam format `.glb`.
3. **Software Engineer 1 (Core Engine & Frontend):** Mengintegrasikan aset 3D ke browser (Three.js) dengan mekanik *infinity run*, sistem skor (+50/rintangan) dan peningkatan intensitas per 500 poin, alur peringatan + panduan mulut sebelum pengurangan nyawa, integrasi Web Audio API ke model Edge AI, serta seluruh antarmuka UI/UX.
4. **Software Engineer 2 (Data Localizer & PDF Architect):** Merancang sistem kalkulasi waktu lokal anti-manipulasi untuk regenerasi nyawa (1 nyawa per 1 jam, maks 3 nyawa), operasi CRUD dan mekanisme *auto-reset* statistik per satu permainan di `LocalStorage`, visualisasi grafik sesi, serta generator laporan PDF klinis di sisi *client*.
5. **Project Manager (Product Validation & Game Balancing):** Merancang kurva eskalasi intensitas rintangan per 500 poin (frekuensi, ritme, dan distribusi suku kata `bu`, `ma`, `pa`, `ti`), memvalidasi format laporan PDF klinis, serta memastikan alur kerja (*sprint*) tim sesuai jadwal lomba.

### 3.4. Struktur Repositori & Direktori (GitHub)
Untuk mencegah konflik pengelolaan *file* antar anggota tim, struktur direktori repositori (berbasis Next.js App Router) disepakati sebagai berikut:

```text
wicara3d-web/
│
├── public/                       # (Ranah AI & 3D Specialist) Aset statis client-side
│   ├── models/                   # File .glb / .gltf (Karakter, Track Infinity Run, Panduan Mulut, Tema Opsional)
│   ├── ai-models/                # File model TensorFlow.js (.json & .bin) [TIDAK DIUBAH]
│   └── sounds/                   # Efek suara & musik latar
│
├── src/
│   ├── app/                      # (Ranah Frontend) Struktur Halaman / Routing
│   │   ├── page.tsx              # Main Menu (/)
│   │   ├── calibrate/page.tsx    # Halaman Kalibrasi Mic
│   │   ├── play/page.tsx         # Halaman Core Gameplay (Infinity Run Canvas)
│   │   └── statistics/page.tsx   # Halaman Dashboard Statistik Sesi & PDF
│   │
│   ├── components/               # Komponen Reusable
│   │   ├── 3d/                   # Pembungkus file 3D (Three.js / Infinity Run Engine)
│   │   └── ui/                   # Tombol, modal peringatan & panduan mulut, HUD, progress bar
│   │
│   ├── lib/                      # (Ranah Data Localizer & AI Logic)
│   │   ├── ai/                   # syllableClassifier.js (Ekstraksi Log-Mel & Prediksi) [TIDAK DIUBAH]
│   │   ├── audio/                # vadEngine.js (Setup Web Audio API & VAD) [TIDAK DIUBAH]
│   │   ├── storage/              # Fungsi CRUD LocalStorage, regenerasi nyawa & reset sesi
│   │   └── pdf/                  # Fungsi generator PDF klinis per sesi
│   │
│   ├── hooks/                    # React Hooks khusus
│   │   └── useGameState.ts       # Logika nyawa, cooldown 1 jam/nyawa, skor, & sesi
│   │
│   └── types/                    # Definisi tipe data TypeScript (interfaces)
│
├── docs/                         # (Ranah PM) Project Brief, Game Balancing, & Validasi Klinis
├── next.config.ts
├── package.json
└── README.md                     # Aturan kontribusi & cara run project lokal
```

---

## BAB IV
## STRUKTUR HALAMAN & DESAIN

### 4.1. Sitemap
| No | Halaman | URL |
| :--- | :--- | :--- |
| 1 | Inisialisasi & Main Menu | `/` |
| 2 | Mic Calibration Page | `/calibrate` |
| 3 | Core Gameplay Canvas (Infinity Run) | `/play` |
| 4 | Session Statistics & PDF Report | `/statistics` |

### 4.2. Blueprint dan Alur Sistem Aplikasi

#### 4.2.1. Inisialisasi Instan & Regenerasi Nyawa (Tanpa Login)
1. Sistem membaca *LocalStorage*. Jika data kosong, buat data JSON *default* (`current_lives: 3`, `high_score: 0`).
2. Jika `current_lives < 3`, sistem menghitung selisih waktu saat ini terhadap `last_life_regen_timestamp`. Setiap kelipatan **3.600 detik (1 jam)** memulihkan **+1 nyawa** hingga maksimal 3 nyawa (total maksimal 3 jam dari 0 ke 3 nyawa).
3. Selama `current_lives > 0`, tombol **"Mulai Bermain"** tetap aktif. Jika `current_lives === 0`, tombol terkunci dan menampilkan *Countdown Timer* menuju pemulihan nyawa pertama (maksimal `01:00:00`).

#### 4.2.2. Kalibrasi Lingkungan Vokal
1. Web meminta izin *Microphone*.
2. Pengguna diam 3 detik (mengukur kebisingan ruangan / *noise floor*) lalu bersuara 3 detik (mengukur *baseline loudness*). Parameter kalibrasi disimpan di sesi aktif sebelum masuk ke `/play`.

#### 4.2.3. Core Gameplay (Infinity Run, Rintangan & Nyawa)
1. **Reset Statistik Sesi:** Setiap kali sesi *play* baru dimulai, objek `current_session_statistics` di-reset ke nol agar perhitungan hanya merekam 1 permainan aktif tersebut.
2. **Movement Loop (VAD):** Algoritma `vadEngine.js` berjalan pada `requestAnimationFrame`. Selama suara stabil di atas *threshold*, karakter berlari maju menyusuri lintasan tanpa batas dan durasi napas direkam.
3. **Obstacle Loop & Scoring:** Saat mendekati rintangan, karakter berhenti dan UI menampilkan instruksi suku kata target (`BU`, `MA`, `PA`, atau `TI`). Pemain melafalkan suku kata lalu dinilai oleh `syllableClassifier.js`:
   * **Benar:** Rintangan hancur/dilewati, **skor bertambah +50 poin**, karakter melanjutkan lari.
   * **Gagal Pertama (Peringatan):** Muncul **modal peringatan** beserta **ilustrasi/panduan posisi mulut dan lidah** untuk suku kata target. Pemain diberi kesempatan mengulang (nyawa belum berkurang).
   * **Gagal Kedua (Setelah Peringatan):** Jika pemain masih gagal setelah melihat panduan, **nyawa berkurang 1** dan *timestamp* regenerasi mulai berjalan jika sebelumnya nyawa penuh (3 → 2).
4. **Eskalasi Intensitas & Perubahan Tema Opsional:**
   * Setiap mencapai kelipatan **500 poin** (500, 1000, 1500, dst.), tingkat intensitas rintangan meningkat (jarak antar rintangan makin rapat / tempo tantangan lebih cepat).
   * *(Opsional, bergantung kesiapan aset 3D)* Tema lingkungan berubah tiap kelipatan 500 poin: **Cerah** (`0–499`) → **Hujan** (`500–999`) → **Salju** (`1000–1499`). Mulai skor **`>= 1500`**, tema lingkungan tetap bertahan dan tidak berubah lagi.
5. **Akhir Sesi Permainan:** Sesi berakhir apabila nyawa habis (`0`) atau pemain menekan tombol **Berhenti / Selesai**. Sistem menyimpan hasil kalkulasi 1 permainan tersebut ke `current_session_statistics`, memperbarui `high_score` jika terlampaui, lalu mengarahkan pemain ke `/statistics`.

#### 4.2.4. Dasbor Statistik Per-Sesi & Ekspor PDF
1. Halaman `/statistics` membaca `current_session_statistics` dari 1 permainan yang baru saja selesai dan merendernya menjadi grafik durasi napas serta grafik akurasi 4 suku kata (`BU`, `MA`, `PA`, `TI`).
2. Klik **"Unduh Laporan Klinis (PDF)"**: `html2canvas` dan `jsPDF` mencetak rangkuman sesi tersebut menjadi satu halaman PDF medis siap unduh.
3. Saat pemain kembali menekan **"Main Lagi"** (selama nyawa > 0), data statistik sesi sebelumnya otomatis di-reset untuk digantikan oleh permainan baru.

### 4.3. Rincian Konten Halaman

#### 4.3.1. Main Menu / Landing Page (`/`)
| No | Elemen UI | Tipe | Deskripsi |
| :--- | :--- | :--- | :--- |
| 1 | Logo & Hero | Section | Menampilkan Logo Wicara3D, ilustrasi karakter ramah anak, dan rekor *High Score*. |
| 2 | Status Nyawa & Timer | Badge | Menampilkan jumlah nyawa (`0/3` s.d. `3/3`). Jika nyawa `< 3`, menampilkan hitung mundur pemulihan +1 nyawa berikutnya (`00:59:59`). |
| 3 | Action Buttons | Button | Tombol **"Mulai Bermain"** (aktif selama nyawa > 0, mengarah ke `/calibrate` atau `/play`) dan tombol **"Statistik Sesi Terakhir"** (`/statistics`). |

#### 4.3.2. Mic Calibration Page (`/calibrate`)
| No | Elemen UI | Tipe | Deskripsi |
| :--- | :--- | :--- | :--- |
| 1 | Instruksi Kalibrasi | Card | Panduan langkah 3 detik diam dan 3 detik bersuara untuk kalibrasi mikrofon. |
| 2 | Live Audio Meter | Bar | Indikator level suara *real-time* saat kalibrasi berlangsung. |
| 3 | Lanjut Bermain | Button | Aktif setelah kalibrasi selesai untuk langsung masuk ke arena `/play`. |

#### 4.3.3. Core Gameplay Page (`/play`)
| No | Elemen UI | Tipe | Deskripsi |
| :--- | :--- | :--- | :--- |
| 1 | WebGL Canvas | Canvas | Area utama *infinity run* yang merender lintasan, karakter, rintangan, dan *(opsional)* efek cuaca/tema map. |
| 2 | HUD (Head-Up Display) | Overlay | Menampilkan **Skor saat ini** (+50 per rintangan), indikator level intensitas, **Sisa Nyawa (3 Hati)**, bar volume suara VAD *real-time*, dan tombol **Berhenti/Selesai**. |
| 3 | Phoneme Prompt | Modal/Overlay | Muncul saat bertemu rintangan, menampilkan teks besar suku kata target (`BU`, `MA`, `PA`, atau `TI`) dan indikator mikrofon aktif. |
| 4 | Warning & Mouth Guide | Modal (2D/3D) | Muncul setelah gagal pertama di rintangan. Menampilkan pesan peringatan ramah beserta ilustrasi/animasi panduan posisi mulut & lidah sebelum percobaan ulang. |

#### 4.3.4. Session Statistics Page (`/statistics`)
| No | Elemen UI | Tipe | Deskripsi |
| :--- | :--- | :--- | :--- |
| 1 | Ringkasan Sesi | Section | Menampilkan label **"Hasil Sesi Permainan Terakhir"**, Skor Akhir, Total Rintangan Dilewati, Durasi Bermain, dan Durasi Napas Maksimal/Rata-rata. |
| 2 | Grafik Durasi Napas | Chart | Grafik tren durasi kestabilan napas sepanjang 1 sesi permainan. |
| 3 | Grafik Akurasi Suku Kata | Chart | Grafik batang persentase akurasi khusus 4 suku kata target (`BU`, `MA`, `PA`, `TI`) pada sesi tersebut. |
| 4 | Action Buttons | Button | Tombol **"Unduh Laporan Klinis (PDF)"** dan tombol **"Main Lagi"** (dengan catatan statistik sesi akan di-reset saat permainan baru dimulai). |