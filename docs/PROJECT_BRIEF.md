# PROJECT BRIEF
**WEB GAME DEVELOPMENT: WICARA3D (TERAPI ARTIKULASI & PERNAPASAN)**
**2026/2027**

Disusun oleh :
**[NAMA KAMU/TIM]**
PROJECT MANAGER
**[NAMA UNIVERSITAS/INSTITUSI]**
2026
Versi 1.1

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
Pengembangan Web Game **Wicara3D** dilatarbelakangi oleh kebutuhan inovasi dalam terapi wicara bagi penyandang disleksia, *speech delay*, maupun pasien pasca-stroke. Metode terapi konvensional seringkali membosankan dan kurang terukur untuk dilakukan secara mandiri di rumah. Oleh karena itu, Wicara3D dirancang sebagai *game* interaktif berbasis web (tanpa perlu instalasi aplikasi atau *login* yang menyulitkan) yang memanfaatkan kecerdasan buatan (*Edge AI*) untuk memproses vokal dan artikulasi pengguna secara *real-time* langsung dari *browser*.

### 1.2. Maksud dan Tujuan
Pengembangan Web Game Wicara3D memiliki maksud dan tujuan sebagai berikut:
1. Memberikan alternatif terapi wicara dan pernapasan yang menyenangkan (gamifikasi) tanpa hambatan akses (*no-login barrier*).
2. Melatih stabilitas pernapasan pengguna melalui mekanik *movement* karakter berbasis ketahanan volume suara.
3. Melatih ketepatan artikulasi fonem (suku kata) melalui mekanik melewati rintangan berbasis validasi kecerdasan buatan (AI).
4. Menyediakan fitur *Dynamic Difficulty* berbasis kelelahan (sistem nyawa dan *cooldown* 6 jam) untuk mencegah pasien *tantrum* atau kelelahan vokal.
5. Menghasilkan laporan statistik klinis (berupa PDF) secara otomatis untuk diserahkan kepada terapis atau dokter.

---

## BAB II
## RUANG LINGKUP DAN KEBUTUHAN FUNGSIONAL

### 2.1. Ruang Lingkup Pengembangan
Ruang lingkup pada pengembangan Web Game Wicara3D mencakup pembuatan modul deteksi suara (*Voice Activity Detection*) dan artikulasi (AI Classification) berbasis *Client-Side/Edge AI*, antarmuka WebGL 3D untuk *gameplay*, serta pengelolaan data lokal (*LocalStorage/IndexedDB*) untuk pelacakan progres dan *generate* laporan PDF.

### 2.2. Kebutuhan Fungsional
Berikut adalah rincian fitur dan fungsionalitas sistem berbasis *client-side*:

| No | Modul/Halaman | Fitur | Deskripsi |
| :--- | :--- | :--- | :--- |
| 1 | Pengecekan State (Sistem) | Autentikasi Lokal | Sistem membaca JSON di *LocalStorage* secara otomatis saat web dibuka untuk memuat progres level, jumlah nyawa, dan *timer cooldown* tanpa proses *login*. |
| 2 | Kalibrasi Suara | Kalibrasi Mic | Mini-game awal selama 6 detik untuk mengukur tingkat kebisingan ruangan (*noise threshold*) dan volume vokal dasar pengguna. |
| 3 | Main Menu & Map | Pemilihan Stage | Antarmuka peta visual berisi 3 Stage (Tema: Hutan, Gurun, Salju) yang masing-masing memiliki 10 Level berurutan (Total 30 Level). |
| 4 | Core Gameplay | Voice Movement & Phoneme Obstacle | 1. **Movement:** Karakter berjalan maju otomatis selama suara pemain stabil. <br>2. **Obstacle:** Karakter berhenti, AI meminta pelafalan suku kata tertentu (misal: "PA"). Jika benar, rintangan hancur. |
| 5 | Visual Feedback | X-Ray 3D Corection | Jika pemain gagal melafalkan suku kata dengan benar (*strike*), muncul pop-up 3D model anatomi mulut transparan yang mencontohkan posisi lidah yang benar. |
| 6 | Fatigue System | Manajemen Nyawa & Cooldown | Pengguna memiliki 3 nyawa. 3 kali *strike* berturut-turut di satu rintangan akan mengurangi 1 nyawa. Jika nyawa habis (0), web terkunci dari fitur *play* selama 6 jam. |
| 7 | Dashboard Statistik | Report & Generate PDF | Menampilkan grafik durasi napas dan akurasi huruf. Terdapat tombol untuk mengekspor data tersebut menjadi dokumen PDF medis. |

---

## BAB III
## SPESIFIKASI TEKNIS & ARSITEKTUR

### 3.1. Teknologi yang Digunakan
| Kategori | Tech Stack |
| :--- | :--- |
| Web Framework & UI | React.js / Next.js (TypeScript) + Tailwind CSS |
| 3D Engine & Assets | Three.js / WebGL + Blender (GLTF/GLB formats) |
| Audio Input API | Web Audio API |
| AI / ML Client-Side | TensorFlow.js / ONNX Web |
| Database / Storage | LocalStorage / IndexedDB (Client-only) |
| PDF Generator | jsPDF + html2canvas |

### 3.2. Skema Penyimpanan Data (Local Cache JSON)
Karena menggunakan pendekatan *No-Login/Cache-only*, database relasional diganti dengan skema JSON lokal di browser:

```json
{
  "user_state": {
    "current_lives": 3,
    "last_life_lost_timestamp": "2026-11-15T12:00:00Z",
    "is_in_cooldown": false
  },
  "progress": {
    "unlocked_stages": [1],
    "highest_level_reached": 4
  },
  "statistics": {
    "total_play_time_seconds": 3600,
    "phoneme_accuracy": {
      "pa": {"attempts": 10, "success": 8},
      "ma": {"attempts": 5, "success": 1}
    },
    "max_breath_duration_seconds": 8.5
  }
}
```

### 3.3. Pembagian Peran Tim (Jobdesk - 5 Anggota)
1. **AI/ML Specialist (Edge AI & Audio Processing):** Melatih model klasifikasi suku kata target dan deteksi suara stabil (VAD). Bertugas mengonversi model ke format `TensorFlow.js / ONNX Web` agar berjalan instan tanpa server di *browser*.
2. **3D Game Specialist (WebGL Assets):** Mendesain 3 Stage modular, animasi karakter, rintangan, serta model anatomi 3D (X-Ray mulut/lidah) beserta *rigging/morph targets* di Blender.
3. **Software Engineer 1 (Core Engine & Frontend):** Mengintegrasikan aset 3D ke web browser (Three.js), membuat antarmuka UI/UX, dan menangani Web Audio API untuk menangkap suara *real-time* ke model AI.
4. **Software Engineer 2 (Data Localizer & PDF Architect):** Merancang skema keamanan waktu lokal untuk sistem *cooldown* 6 jam (mencegah *cheat* waktu PC), operasi CRUD untuk JSON `LocalStorage`, serta membangun fungsi *Generator PDF* di sisi *client*.
5. **Project Manager (Product Validation & Level Design):** Merancang matriks kesulitan 30 level (kapan huruf "pa" muncul), memvalidasi format laporan PDF ke dokter spesialis wicara/SLB, serta memastikan alur kerja (*sprint*) tim sesuai dengan jadwal lomba.

### 3.4. Struktur Repositori & Direktori (GitHub)
Untuk mencegah konflik pengelolaan *file* antar anggota tim, struktur direktori repositori (berbasis Next.js App Router) disepakati sebagai berikut:

```text
wicara3d-web/
│
├── public/                       # (Ranah AI & 3D Specialist) Aset statis client-side
│   ├── models/                   # Tempat file .glb / .gltf (Karakter, Stage, X-Ray)
│   ├── ai-models/                # File model TensorFlow.js (.json & .bin)
│   └── sounds/                   # Efek suara & musik latar
│
├── src/
│   ├── app/                      # (Ranah Frontend) Struktur Halaman / Routing
│   │   ├── (main)/page.tsx       # Main Menu (/)
│   │   ├── calibrate/page.tsx    # Halaman Kalibrasi Mic
│   │   ├── stages/page.tsx       # Halaman Pemilihan Stage & Level
│   │   ├── play/page.tsx         # Halaman Gameplay Canvas
│   │   └── statistics/page.tsx   # Halaman Dashboard Statistik
│   │
│   ├── components/               # Komponen Reusable
│   │   ├── 3d/                   # Kodingan pembungkus file 3D (Three.js/React Three Fiber)
│   │   └── ui/                   # Kodingan tombol, modal, HUD, progress bar
│   │
│   ├── lib/                      # (Ranah Backend/Localizer & AI Logic)
│   │   ├── ai/                   # Logika pemuatan model AI dan ekstraksi audio
│   │   ├── audio/                # Setup Web Audio API & VAD analyzer
│   │   ├── storage/              # Fungsi CRUD LocalStorage (Data Manager)
│   │   └── pdf/                  # Fungsi generator PDF klinis
│   │
│   ├── hooks/                    # React Hooks khusus
│   │   └── useGameState.ts       # Logika pengurangan nyawa & cooldown
│   │
│   └── types/                    # Definisi tipe data TypeScript (interfaces)
│
├── next.config.js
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
| 3 | Stage & Level Selection | `/stages` |
| 4 | Core Gameplay Canvas | `/play?stage=1&level=2` |
| 5 | Statistics & PDF Report | `/statistics` |

### 4.2. Blueprint dan Alur Sistem Aplikasi

#### 4.2.1. Inisialisasi Instan & Pengecekan State (Tanpa Login)
1. Sistem membaca *LocalStorage*. Jika data kosong, buat data JSON *default* (3 nyawa).
2. Jika ada riwayat nyawa = 0, sistem mengecek *timestamp*. Jika belum berlalu 6 jam, rute ke `/stages` dikunci dan halaman utama menampilkan *Countdown Timer*.

#### 4.2.2. Kalibrasi Lingkungan Vokal
1. Web meminta izin *Microphone*.
2. Pengguna diam 3 detik (mengukur kebisingan) lalu bersuara 3 detik (mengukur baseline *loudness*). Angka ini ditahan di RAM selama sesi berjalan.

#### 4.2.3. Core Gameplay (Suara & Artikulasi)
1. **Movement Loop:** Algoritma VAD di-looping via JS `requestAnimationFrame`. Jika volume > threshold, Three.js merender animasi karakter berlari maju.
2. **Obstacle Loop:** Saat karakter mencapai titik kordinat tertentu, game berhenti (*pause*). UI menampilkan teks suku kata target. Pemain bersuara -> AI menilai. Benar: animasi hancur, Lanjut. Salah: Strike bertambah, memicu UI X-Ray 3D. 
3. **Strike Penalty:** Mencapai 3 strike -> Kurangi 1 nyawa. Halaman kembali ke peta utama. Fungsi JS menimpa file JSON lokal untuk menyimpan *state*.

#### 4.2.4. Dasbor Statistik & Ekspor PDF
1. Data JSON diparsing menjadi visual chart (Chart.js / Recharts) di menu statistik.
2. Klik "Ekspor": `html2canvas` dan `jsPDF` mencetak elemen HTML menjadi satu halaman PDF berdesain formal medis untuk diunduh langsung ke PC pengguna.

### 4.3. Rincian Konten Halaman

#### 4.3.1. Main Menu / Landing Page
| No | Elemen UI | Tipe | Deskripsi |
| :--- | :--- | :--- | :--- |
| 1 | Logo & Hero | Section | Menampilkan Logo Wicara3D dan ilustrasi karakter game yang ramah anak. |
| 2 | Status Nyawa | Badge | Menampilkan indikator Heart/Nyawa (misal: 3/3). Jika 0, digantikan oleh Timer Hitung Mundur (05:59:59). |
| 3 | Action Buttons | Button | Terdiri dari 2 tombol besar: "Mulai Bermain" dan "Statistik Saya". |

#### 4.3.2. Stage & Level Selection Page
| No | Elemen UI | Tipe | Deskripsi |
| :--- | :--- | :--- | :--- |
| 1 | Back Navigation | Button | Kembali ke Main Menu. |
| 2 | Maps / Slider | Section | Peta horizontal yang menampilkan 3 area besar (Hutan, Gurun, Salju). |
| 3 | Level Nodes | Button Grid | Titik-titik level (1-10) per map. Level yang belum terbuka diberi ikon gembok (*locked*). |

#### 4.3.3. Core Gameplay Page
| No | Elemen UI | Tipe | Deskripsi |
| :--- | :--- | :--- | :--- |
| 1 | WebGL Canvas | Canvas | Area utama yang merender dunia 3D, karakter, dan rintangan. |
| 2 | HUD (Head-Up Display)| Overlay | Menampilkan Progress Bar jarak ke garis *finish*, indikator volume suara (bar hijau/merah) secara *real-time*, dan sisa *Strike*. |
| 3 | Phoneme Prompt | Modal/Overlay| Muncul saat bertemu rintangan, berisi teks besar (misal: "Ucapkan: PA") dan ikon mikrofon berkedip. |
| 4 | X-Ray Corrector | 3D Modal | Muncul jika pelafalan salah. Menampilkan animasi 3D penampang mulut transparan yang bergerak otomatis. |

#### 4.3.4. Statistics Page
| No | Elemen UI | Tipe | Deskripsi |
| :--- | :--- | :--- | :--- |
| 1 | Rekap Data | Section | Menampilkan "Total Waktu Bermain" dan "Rata-rata Durasi Napas". |
| 2 | Grafik Akurasi | Chart | Grafik batang vertikal menunjukkan skor akurasi per suku kata (misal: "PA" 80%, "TI" 40%). |
| 3 | Export Action | Button | Tombol "Unduh Laporan Klinis (PDF)" yang langsung memproses *download*. |