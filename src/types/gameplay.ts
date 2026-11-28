// src/types/gameplay.ts
// Definisi tipe data dan helper fungsional untuk engine Infinity Run Wicara3D

export type Season = "cerah" | "hujan" | "salju";

export type TargetSyllable = "BU" | "MA" | "PA" | "TI";

export const TARGET_SYLLABLES_LIST: readonly TargetSyllable[] = ["BU", "MA", "PA", "TI"];
export const POINTS_PER_OBSTACLE = 50;
export const INTENSITY_STEP_SCORE = 500;

export const VOICE_GUIDE_PATHS: Record<TargetSyllable, string> = {
  BU: "/sounds/voice_bu.mp3",
  MA: "/sounds/voice_ma.mp3",
  PA: "/sounds/voice_pa.mp3",
  TI: "/sounds/voice_ti.mp3",
};

export interface SyllableGuideInfo {
  syllable: TargetSyllable;
  label: string;
  mouthClip: TargetSyllable;
  articulationTip: string;
  phoneticDescription: string;
}

export const SYLLABLE_GUIDE_DATA: Record<TargetSyllable, SyllableGuideInfo> = {
  BU: {
    syllable: "BU",
    label: "BU",
    mouthClip: "BU",
    articulationTip: "Rapatkan kedua bibir hingga tertutup sempurna, tahan sedikit udara di rongga mulut, lalu lepaskan dengan suara vokal bulat 'U'.",
    phoneticDescription: "Konsonan bilabial bersuara [b] diikuti vokal belakang bundar [u].",
  },
  MA: {
    syllable: "MA",
    label: "MA",
    mouthClip: "MA",
    articulationTip: "Rapatkan kedua bibir dan biarkan udara mengalir keluar melalui hidung (nasal), lalu buka mulut lebar-lebar dengan vokal 'A'.",
    phoneticDescription: "Konsonan bilabial nasal [m] diikuti vokal terbuka tengah [a].",
  },
  PA: {
    syllable: "PA",
    label: "PA",
    mouthClip: "PA",
    articulationTip: "Katupkan kedua bibir rapat tanpa suara pita suara (tak bersuara), lalu lepaskan letupan udara yang kuat dan buka dengan vokal 'A'.",
    phoneticDescription: "Konsonan bilabial letup tak bersuara [p] diikuti vokal terbuka tengah [a].",
  },
  TI: {
    syllable: "TI",
    label: "TI",
    mouthClip: "TI",
    articulationTip: "Sentuhkan ujung lidah ke gusi atas di belakang gigi seri atas, lepaskan letupan udara, lalu tarik sudut bibir ke samping untuk vokal 'I'.",
    phoneticDescription: "Konsonan alveolar letup tak bersuara [t] diikuti vokal depan tertutup [i].",
  },
};

/**
 * Menghitung tema musim berdasarkan skor sesuai aturan Brief:
 * - 0–499: Cerah
 * - 500–999: Hujan
 * - 1000–1499: Salju
 * - >= 1500: Terkunci di Salju
 */
export function getSeasonFromScore(score: number): Season {
  if (score < 500) return "cerah";
  if (score < 1000) return "hujan";
  return "salju"; // 1000+ tetap salju
}

/**
 * Level intensitas meningkat setiap kelipatan 500 poin (Lv 1, Lv 2, Lv 3, Lv 4+)
 */
export function getIntensityLevel(score: number): number {
  return Math.floor(score / 500) + 1;
}

/**
 * Jarak antar rintangan semakin rapat seiring eskalasi intensitas (meter ke depan -Z)
 */
export function getObstacleSpawnDistance(score: number): number {
  const level = getIntensityLevel(score);
  switch (level) {
    case 1:
      return 42; // Jarak nyaman untuk awal
    case 2:
      return 34; // Mulai menantang
    case 3:
      return 28; // Cepat & rapat
    default:
      return 22; // Intensitas tinggi (>= 1500)
  }
}

/**
 * Kecepatan lintasan meningkat bertahap setiap kelipatan 500 poin (m/s)
 */
export function getTrackSpeed(score: number): number {
  const level = getIntensityLevel(score);
  switch (level) {
    case 1:
      return 10;
    case 2:
      return 11.5;
    case 3:
      return 13;
    default:
      return 14.5;
  }
}
