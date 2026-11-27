# Wicara3D — Web Game Terapi Artikulasi & Pernapasan Berbasis Edge AI

Web game terapi wicara interaktif berbasis browser (**Next.js + Three.js + TensorFlow.js**) tanpa login (*No-Login / LocalStorage only*) dengan sistem 3 Nyawa (*cooldown* 6 jam), 3 Stage (30 Level), umpan balik X-Ray 3D, dan ekspor laporan klinis PDF.

Dokumentasi lengkap spesifikasi sistem tersedia di [`docs/PROJECT_BRIEF.md`](docs/PROJECT_BRIEF.md).

## 1. Peta Kepemilikan Folder (Anti-Conflict Rules)

Setiap anggota tim hanya mengedit file di area tanggung jawabnya masing-masing agar tidak terjadi *merge conflict*:

| Peran | Folder Tanggung Jawab | Catatan Penting |
| :--- | :--- | :--- |
| **AI/ML Specialist** | `public/ai-models/`<br>`src/lib/ai/`<br>`src/lib/audio/` | Model TF.js (`bu`, `ma`, `pa`, `ti`, `lainnya`), Log-Mel pipeline, & VAD suara stabil. **Status: Ready.** |
| **3D Game Specialist** | `public/models/`<br>`public/sounds/` | Wajib ekspor ke format **`.glb` / `.gltf`** (low-poly/Draco). **Jangan push file mentah `.blend` / `.fbx`.** |
| **SE 1 (Core Engine & Frontend)** | `src/app/`<br>`src/components/3d/`<br>`src/components/ui/` | Halaman (`/`, `/calibrate`, `/stages`, `/play`, `/statistics`), integrasi Three.js & Web Audio API. |
| **SE 2 (Data Localizer & PDF)** | `src/lib/storage/`<br>`src/lib/pdf/`<br>`src/hooks/`<br>`src/types/` | Skema JSON `LocalStorage`, logika 3 nyawa & *cooldown* 6 jam (`useGameState.ts`), dan generator PDF (`jsPDF` + `html2canvas`). |
| **Project Manager** | `docs/` | `PROJECT_BRIEF.md`, matriks desain 30 level (`docs/level-design/`), & catatan validasi klinis. |

## 2. Catatan Integrasi Modul Edge AI (untuk SE 1 & SE 2)

* Model dimuat dari path publik **`/ai-models`** (`classifier.load('/ai-models')`).
* Jalankan hanya `vadEngine.js` saat fase *Movement* (ringan di CPU), dan panggil `syllableClassifier.js` hanya saat fase *Obstacle* agar GPU tetap fokus merender 3D di 60 FPS.
* Ambang lolos default ada di `public/ai-models/preprocess_config.json` (`"confidence_threshold": 0.72`).

## 3. Cara Menjalankan Proyek di Lokal

Pastikan **Node.js (v18+)** dan **Git LFS** sudah terinstal:

```bash
git lfs install
git clone https://github.com/Zeustain/wicara3d-web.git
cd wicara3d-web
npm install
npm run dev
```

Buka `http://localhost:3000` di browser.

## 4. Aturan Branching Git

**Jangan pernah *push* langsung ke branch `main`.**

1. `main` — Khusus versi stabil / siap demo lomba.
2. `dev` — Branch integrasi harian tim.
3. Buat branch fitur baru dari `dev` sesuai peran:
   * `feat/3d-stage-hutan`
   * `feat/game-movement-vad`
   * `feat/storage-hearts-cooldown`
   * `feat/pdf-clinical-report`
   * `docs/level-blueprint`
4. Setelah selesai, buka **Pull Request (PR)** ke branch `dev`.