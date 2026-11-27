# Panduan Integrasi SE 2 (Storage, Cooldown, Statistik & PDF)

Dokumen ini merangkum kontrak API dari area SE 2 (`src/types/`, `src/lib/storage/`, `src/lib/pdf/`, `src/hooks/`) agar SE 1 dapat langsung mengintegrasikannya ke halaman UI (`/play`, `/stages`, `/statistics`, dll.) tanpa perlu membaca detail internal penyimpanan.

---

## 1. Hook Utama: `useGameState()`

Import dari `@/hooks/useGameState` (hanya di Client Component dengan `"use client"`).

```tsx
"use client";

import { useGameState } from "@/hooks/useGameState";
import type { SyllablePredictionResult, TargetSyllable, VADFrameResult } from "@/types/game";

export function PlayExample() {
  const {
    ready,
    data,
    lives,
    canPlay,
    cooldownRemainingMs,
    cooldownLabel, // "05:59:59" (langsung akurat saat mount, tidak berkedip "00:00:00")
    loseLife,
    recordPhoneme,
    recordBreath,
    recordBreathMs,
    addPlayTime,
    completeLevel,
    reset,
  } = useGameState();

  if (!ready) return <p>Memuat data...</p>;

  // Contoh: setelah AI menilai pelafalan target suku kata
  const handlePrediction = (target: TargetSyllable, result: SyllablePredictionResult) => {
    const isCorrect = result.passedThreshold && result.predictedClass === target;
    // Kelas "lainnya" atau string kosong otomatis diabaikan jika tidak sengaja dikirim
    recordPhoneme(target, isCorrect);
  };

  // Contoh: setelah satu rintangan VAD selesai (langsung terima milidetik dari VADEngine)
  const handleBreathDone = (vadFrame: VADFrameResult) => {
    if (vadFrame.maxStableDurationMs) {
      recordBreathMs(vadFrame.maxStableDurationMs);
    }
  };

  // Contoh: 3x gagal di rintangan -> kurangi nyawa (aman jika dipanggil saat cooldown)
  const handleObstacleFailed = () => loseLife();

  // Contoh: level selesai -> buka level berikutnya & stage terkait
  const handleLevelWin = (globalLevel: number, elapsedSeconds: number) => {
    addPlayTime(elapsedSeconds);
    completeLevel(globalLevel);
  };

  return (
    <div>
      <p>Nyawa: {lives} / 3</p>
      {!canPlay && <p>Istirahat dulu: {cooldownLabel} ({cooldownRemainingMs} ms)</p>}
    </div>
  );
}
```

Catatan perilaku penting:
- **Sinkronisasi antar-tab**: `useGameState()` mendengarkan event `window` `"storage"` untuk `STORAGE_KEY`, sehingga perubahan nyawa/progres di satu tab otomatis memperbarui tab lain.
- **Anti-reset cooldown**: `loseLife()` tidak akan mereset timer cooldown 6 jam bila user sudah berada dalam kondisi cooldown.

---

## 2. Helper Level & Statistik: `src/lib/storage/helpers.ts`

```ts
import {
  fromGlobalLevel,
  getStatisticsSummary,
  isLevelUnlocked,
  toGlobalLevel,
} from "@/lib/storage/helpers";

// 1) Mapping URL /play?stage=2&level=3 <-> level global (1..30)
const globalLvl = toGlobalLevel(2, 3); // 13
const { stage, level } = fromGlobalLevel(13); // { stage: 2, level: 3 }

// 2) Cek kunci tombol level di halaman pilih stage
const unlocked = isLevelUnlocked(data.progress, 2, 3); // boolean

// 3) Data siap pakai untuk halaman /statistics & grafik
const summary = getStatisticsSummary(data);
// summary = {
//   totalPlayTimeFormatted: "12 menit 30 detik",
//   averageBreathSeconds: 3.4,
//   maxBreathSeconds: 5.2,
//   overallAccuracyPercent: 78,
//   phonemeChartData: [
//     { phoneme: "ti", label: "TI", attempts: 4, success: 2, accuracy: 50, status: "Cukup" },
//     { phoneme: "bu", label: "BU", attempts: 5, success: 4, accuracy: 80, status: "Baik" },
//     ... // selalu mencakup semua TARGET_SYLLABLES ("bu", "ma", "pa", "ti") + fonem lain,
//         // terurut dari akurasi terendah ke tertinggi
//   ],
// }
```

---

## 3. Ekspor Laporan Klinis PDF: `generateClinicalReport()`

Import dari `@/lib/pdf/report`. Library `jspdf`, `jspdf-autotable`, dan `html2canvas` di-load secara dinamis saat tombol ditekan sehingga tidak membebani bundle awal.

```tsx
"use client";

import { useRef } from "react";
import { useGameState } from "@/hooks/useGameState";
import { generateClinicalReport } from "@/lib/pdf/report";

export function ExportPdfButton({ patientName }: { patientName?: string }) {
  const { data } = useGameState();
  const chartRef = useRef<HTMLDivElement>(null);

  const handleExport = async () => {
    if (!data) return;
    await generateClinicalReport(data, {
      patientName,
      // Opsional: jika html2canvas gagal (mis. warna oklch() Tailwind CSS v4)
      // atau chartElement tidak dikirim, PDF otomatis menggambar grafik batang native jsPDF.
      chartElement: chartRef.current,
    });
  };

  return (
    <div>
      <div ref={chartRef}>{/* Komponen chart */}</div>
      <button onClick={handleExport}>Unduh Laporan PDF</button>
    </div>
  );
}
```

---

## 4. Kontrak Tipe AI & VAD (`src/types/game.ts`)

Konstanta dan tipe berikut diselaraskan dengan `public/ai-models/preprocess_config.json`, `src/lib/ai/syllableClassifier.js`, dan `src/lib/audio/vadEngine.js`:
- `TARGET_SYLLABLES` (`["bu", "ma", "pa", "ti"] as const`)
- `TargetSyllable` (`"bu" | "ma" | "pa" | "ti"`)
- `ClassifiedSyllable` (`TargetSyllable | "lainnya"`)
- `SyllablePredictionResult`
- `VADFrameResult`
- `VADCalibrationResult`

---

## 5. Cara Uji Cepat Cooldown (10 Detik) via `.env.local`

Secara default, durasi cooldown adalah **6 jam** (`21_600_000` ms). Untuk pengujian lokal tanpa menunggu 6 jam:

1. Buat atau edit file `.env.local` di root proyek (jangan di-commit):
   ```env
   NEXT_PUBLIC_COOLDOWN_MS=10000
   ```
2. Restart dev server (`npm run dev`).
3. Habiskan 3 nyawa (`loseLife()` 3x) -> cooldown akan berjalan selama **10 detik**, lalu nyawa otomatis pulih kembali menjadi 3.
4. Uji anti-cheat & reload: refresh halaman di tengah countdown 10 detik untuk memastikan `cooldownLabel` langsung menampilkan sisa waktu tanpa berkedip `"00:00:00"`, dan buka 2 tab untuk memverifikasi sinkronisasi antar-tab.
