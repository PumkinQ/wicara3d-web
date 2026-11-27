# Panduan Integrasi SE 2 — Wicara3D v1.2 (Infinity Run)

Dokumen ini merangkum kontrak API dari area SE 2 (`src/types/game.ts`, `src/lib/storage/`, `src/lib/pdf/`, `src/hooks/useGameState.ts`) sesuai `docs/PROJECT_BRIEF.md` v1.2:
- **Mode Permainan**: *Infinity Run* (skor `+50`/rintangan, eskalasi intensitas per `500` poin, tema Cerah/Hujan/Salju).
- **Sistem Nyawa**: Maksimal **3 nyawa**, regenerasi **+1 nyawa setiap 1 jam (`COOLDOWN_MS`)** dengan kalkulasi anti-manipulasi jam.
- **Statistik Per-Sesi**: Disimpan di `current_session_statistics` (dan disinkronkan dengan `statistics`), otomatis di-reset saat `startNewSession()` dipanggil.

---

## 1. Hook Utama: `useGameState()`

Import dari `@/hooks/useGameState` (khusus Client Component dengan `"use client"`).

```tsx
"use client";

import { useGameState } from "@/hooks/useGameState";
import type {
  SyllablePredictionResult,
  TargetSyllable,
  VADFrameResult,
} from "@/types/game";

export function PlayExample() {
  const {
    ready,
    data,
    lives,                  // 0..3
    highScore,              // rekor skor tertinggi persisten
    canPlay,                // true selama ready && lives > 0
    isRegenerating,         // true selama lives < 3
    cooldownRemainingMs,    // sisa ms menuju +1 nyawa berikutnya
    cooldownLabel,          // "00:59:59" (langsung akurat, tanpa kedipan "00:00:00")
    fullLivesRemainingMs,   // sisa ms menuju nyawa penuh 3/3
    fullLivesLabel,         // "02:59:59"
    startNewSession,        // reset statistik sesi baru (nyawa & highScore tetap aman)
    loseLife,               // settle nyawa dulu lalu kurangi 1 nyawa & aktifkan timer 1 jam
    recordPhoneme,          // catat pelafalan ("bu" | "ma" | "pa" | "ti")
    recordBreath,           // catat 1 segmen durasi napas stabil (detik)
    recordBreathMs,         // catat 1 segmen durasi napas stabil (milidetik dari VADEngine)
    recordObstacleCleared,  // +1 rintangan dilewati & update skor + highScore
    finalizeSession,        // simpan skor akhir, durasi, endReason ("game_over" | "stopped")
    addPlayTime,            // tambah durasi bermain sesi (detik)
    reset,                  // reset seluruh data ke default
  } = useGameState();

  if (!ready) return <p>Memuat data...</p>;

  // Mulai sesi Infinity Run baru
  const handleStart = () => startNewSession();

  // Setelah AI menilai pelafalan suku kata target
  const handlePrediction = (target: TargetSyllable, result: SyllablePredictionResult) => {
    const isCorrect = result.passedThreshold && result.predictedClass === target;
    // Kelas "lainnya" atau string kosong otomatis diabaikan
    recordPhoneme(target, isCorrect);
  };

  // Setelah segmen napas stabil selesai (milidetik dari VADEngine)
  const handleBreathSegment = (frame: VADFrameResult) => {
    if (frame.stableDurationMs > 0) {
      recordBreathMs(frame.stableDurationMs);
    }
  };

  // Rintangan dilewati (+50 poin)
  const handleCleared = (nextScore: number) => recordObstacleCleared(nextScore);

  // Gagal kedua setelah panduan mulut -> kurangi 1 nyawa
  const handleSecondFail = () => loseLife();

  // Sesi selesai (nyawa habis atau tombol Berhenti)
  const handleEnd = (score: number, playTimeSeconds: number, isGameOver: boolean) => {
    finalizeSession({
      score,
      playTimeSeconds,
      endReason: isGameOver ? "game_over" : "stopped",
    });
  };

  return (
    <div>
      <p>Nyawa: {lives}/3 | High Score: {highScore}</p>
      {isRegenerating && (
        <p>+1 nyawa dalam {cooldownLabel} (penuh dalam {fullLivesLabel})</p>
      )}
      <button disabled={!canPlay} onClick={handleStart}>Mulai Bermain</button>
    </div>
  );
}
```

Catatan perilaku penting:
- **Pemulihan instan**: Tick 1 detik memeriksa `hasPendingLifeRecovery()` sehingga nyawa langsung bertambah begitu 1 siklus `COOLDOWN_MS` selesai tanpa menunggu checkpoint 10 detik.
- **Anti-hilang nyawa pulih**: `loseLife()` menjalankan `settle()` terlebih dahulu sebelum mengurangi nyawa.
- **Sinkronisasi antar-tab**: `useGameState()` mendengarkan event `window` `"storage"` untuk `STORAGE_KEY`.

---

## 2. Helper Statistik Sesi: `src/lib/storage/helpers.ts`

```ts
import { formatDurationIndo, getStatisticsSummary } from "@/lib/storage/helpers";

const summary = getStatisticsSummary(data);
// summary = {
//   totalPlayTimeFormatted: "3 menit 35 detik",
//   averageBreathSeconds: 4.2,
//   maxBreathSeconds: 7.4,
//   overallAccuracyPercent: 81,
//   phonemeChartData: [
//     { phoneme: "pa", label: "PA", attempts: 5, success: 3, accuracy: 60, status: "Cukup" },
//     { phoneme: "ti", label: "TI", attempts: 4, success: 3, accuracy: 75, status: "Cukup" },
//     { phoneme: "bu", label: "BU", attempts: 4, success: 4, accuracy: 100, status: "Baik" },
//     { phoneme: "ma", label: "MA", attempts: 3, success: 3, accuracy: 100, status: "Baik" },
//   ],
//   sessionId: "2026-11-27T10:15:00.000Z",
//   endReason: "game_over",
//   finalScore: 650,
//   highScore: 1250,
//   obstaclesCleared: 13,
//   breathSegmentsSeconds: [3.1, 5.2, 7.4, 4.0, 2.8],
//   season: "hujan",
//   intensityLevel: 2,
// }
```

---

## 3. Ekspor Laporan Klinis PDF v1.2: `generateClinicalReport()`

Import dari `@/lib/pdf/report`. Library `jspdf`, `jspdf-autotable`, dan `html2canvas` di-load secara dinamis saat tombol ditekan.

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
      // atau chartElement tidak dikirim, PDF otomatis menggambar 2 grafik native jsPDF:
      // 1) Grafik Durasi Kestabilan Napas per Segmen (vertikal + garis rata-rata)
      // 2) Grafik Akurasi Pelafalan per Suku Kata (horizontal)
      chartElement: chartRef.current,
    });
  };

  return (
    <div>
      <div ref={chartRef}>{/* Komponen grafik statistik sesi */}</div>
      <button onClick={handleExport}>Unduh Laporan Klinis (PDF)</button>
    </div>
  );
}
```

---

## 4. Cara Uji Cepat Regenerasi Nyawa (10 Detik/Nyawa) via `.env.local`

Secara default, durasi pemulihan adalah **1 jam per nyawa** (`3_600_000` ms, total 3 jam dari `0/3` ke `3/3`). Untuk pengujian lokal:

1. Buat atau edit `.env.local` di root proyek (jangan di-commit):
   ```env
   NEXT_PUBLIC_COOLDOWN_MS=10000
   ```
2. Restart dev server (`npm run dev`).
3. Uji skenario regenerasi:
   - Kurangi nyawa (`3 -> 2 -> 1 -> 0`): `cooldownLabel` menampilkan hitung mundur `00:00:10` menuju `+1` nyawa berikutnya, dan `fullLivesLabel` menampilkan `00:00:30` menuju penuh `3/3`.
   - Tunggu 10 detik -> nyawa langsung pulih `0 -> 1`, tombol bermain aktif kembali, lalu pulih `1 -> 2` di detik ke-20 dan `2 -> 3` di detik ke-30.
   - Uji refresh halaman di tengah countdown dan buka 2 tab sekaligus untuk memverifikasi sinkronisasi antar-tab & anti-kedip `"00:00:00"`.
