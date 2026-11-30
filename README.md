# Wicara3D — Web Game Terapi Artikulasi & Pernapasan Berbasis Edge AI

**Wicara3D** adalah web game terapi wicara interaktif bergenre *3D Infinity Run* yang berjalan sepenuhnya di browser (**Client-Side Edge AI / No-Login**). Pemain melatih kontrol napas untuk berlari dan melafalkan suku kata target secara *real-time* untuk melewati rintangan, dilengkapi panduan artikulasi mulut 3D, sistem 3 nyawa, serta ekspor laporan klinis PDF per sesi.

> **Live Demo:** [https://wicara3d.vercel.app](https://wicara3d.vercel.app)  
> **Dokumentasi Teknis & Klinis:** [`PROJECT_BRIEF.md`](docs/PROJECT_BRIEF.md) · [`Clinical Validation`](docs/clinical-validation) · [`Level Design`](docs/level-design)

---

## Fitur Utama

- **Kalibrasi Mikrofon Adaptif (6 Detik):** Mengukur *noise floor* ruangan dan ambang vokal pemain secara otomatis sebelum sesi dimulai agar responsif di berbagai lingkungan.
- **Gameplay 3D Infinity Run Interaktif:** Kontrol pergerakan karakter menggunakan durasi suara/pernapasan stabil dengan perubahan suasana dan eskalasi tingkat kesulitan berdasarkan skor.
- **Deteksi Suku Kata Real-Time di Browser (Edge AI):** Mengenali pelafalan suku kata Bahasa Indonesia (**`bu`**, **`ma`**, **`pa`**, **`ti`**, dan kelas penolak **`lainnya`**) secara lokal menggunakan TensorFlow.js tanpa mengirim rekaman suara ke server (menjaga privasi anak & bebas latensi jaringan).
- **Panduan Artikulasi Mulut 3D:** Menampilkan visualisasi gerakan mulut 3D interaktif ketika pemain membutuhkan bantuan pelafalan pada rintangan tertentu.
- **Sistem 3 Nyawa & Penyimpanan Lokal:** Menggunakan `LocalStorage` tanpa proses login, dilengkapi mekanisme regenerasi 1 nyawa per jam.
- **Dashboard Statistik & Laporan Klinis PDF:** Merekam riwayat sesi permainan, akurasi per suku kata, durasi latihan, serta fitur ekspor laporan PDF untuk evaluasi orang tua atau terapis.

---

## Arsitektur Teknis & Pipeline Edge AI

Untuk menjaga kelancaran grafis 3D tetap di **60 FPS** tanpa membebani perangkat, pemrosesan audio dibagi menjadi dua tahap:

1. **Audio Capture (16 kHz Mono):** Menggunakan Web Audio API (`AudioWorklet` dengan *fallback* `ScriptProcessorNode`) dan *downsampling* ke 16.000 Hz.
2. **Fase Lari (Movement — CPU Ringan):** Hanya menjalankan *Voice Activity Detection* (`VADEngine` berbasis RMS & Zero-Crossing Rate) sehingga GPU fokus penuh merender scene Three.js.
3. **Fase Rintangan (Obstacle — Inferensi CNN):**
   - Menangkap audio menggunakan **Pre-Roll Buffer (`5600` sampel / ~350 ms)** agar konsonan awal lembut seperti `/m/` tidak terpotong.
   - Pemusatan energi (`centerAroundPeak`), penghapusan *DC offset*, dan *Auto-Gain Normalization* dengan *guard* kebisingan.
   - Ekstraksi **Log-Mel Spectrogram** (40 Mel bin, 80–7600 Hz, FFT 512) lalu diklasifikasikan oleh model **CNN TensorFlow.js** dengan ambang kepercayaan adaptif per kelas.

---

## Tech Stack

- **Framework & Bahasa:** Next.js 16 (App Router, Turbopack), React, TypeScript
- **3D & Styling:** Three.js, React Three Fiber, Tailwind CSS
- **Edge AI & Audio:** TensorFlow.js, Web Audio API (`AudioWorklet`)
- **Penyimpanan & Laporan:** Browser `LocalStorage`, Ekspor Laporan Klinis PDF

---

## Struktur Proyek

```text
wicara3d-web/
├── docs/                   # Spesifikasi sistem, validasi klinis, dan level design
├── public/
│   ├── ai-models/          # Model TF.js (.json, .bin via Git LFS) & konfigurasi Mel
│   ├── models/             # Aset karakter & lingkungan 3D (.glb/.gltf)
│   └── sounds/             # Efek suara & BGM
└── src/
    ├── app/                # Rute halaman (/, /calibrate, /play, /statistics)
    ├── components/         # Komponen 3D (InfinityRunCanvas, MouthGuide3D) & UI
    ├── hooks/              # Manajemen mikrofon & state sesi permainan
    ├── lib/                # Engine AI, VAD audio, storage lokal, & generator PDF
    └── types/              # Definisi tipe TypeScript
```

---

## Cara Menjalankan di Lokal

> **Prasyarat:** Node.js v18+ dan **Git LFS** (wajib untuk mengunduh bobot model AI dan aset 3D).

1. **Clone repositori dan tarik aset Git LFS:**
   ```bash
   git clone [https://github.com/Zeustain/wicara3d-web.git](https://github.com/Zeustain/wicara3d-web.git)
   cd wicara3d-web
   git lfs pull
   ```

2. **Instal dependensi:**
   ```bash
   npm install
   ```

3. **Jalankan server pengembangan:**
   ```bash
   npm run dev
   ```

4. Buka `http://localhost:3000` di browser (Chrome/Edge disarankan) dan izinkan akses mikrofon saat diminta.

---

## Tim Pengembang

| Nama | Peran |
| :--- | :--- |
| I Kadek Indra Mahottama | AI/ML Specialist |
| I Komang Arjuna Tudung Negara | 3D Game Specialist |
| Bagas Manggala Putra | Software Engineer 1 (Core Engine & Frontend) |
| Gede Yogi Yogesvara Dita Diasta | Software Engineer 2 (Data Localizer & PDF) |
| Nayaka Fikhar Aryasatya | Project Manager & Clinical Design |