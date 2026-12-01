/**
 * Shared perceptual loudness scaling and safe VAD threshold bounds for both
 * /calibrate and /play + GameplayHUD, ensuring the UI bar fill, red threshold
 * marker, and VADEngine run comparison derive from the exact same math.
 */

// Full-scale RMS value mapped to 100% (1.0) on the perceptual sqrt loudness meter.
export const MAX_METER_RMS = 0.25;

// Threshold bounds in normalized meter units [0..1] (max 62% leaves >= 38% headroom).
export const MIN_THRESHOLD_NORMALIZED = 0.245; // ~0.015 RMS
export const MAX_THRESHOLD_NORMALIZED = 0.62; // ~0.0961 RMS

export const MIN_SAFE_THRESHOLD_RMS =
  MAX_METER_RMS * MIN_THRESHOLD_NORMALIZED * MIN_THRESHOLD_NORMALIZED;
export const MAX_SAFE_THRESHOLD_RMS =
  MAX_METER_RMS * MAX_THRESHOLD_NORMALIZED * MAX_THRESHOLD_NORMALIZED;

/**
 * Converts raw frame RMS into perceptual normalized loudness in [0, 1].
 */
export function rmsToNormalized(rms: number): number {
  if (!Number.isFinite(rms) || rms <= 0) return 0;
  return Math.min(1, Math.sqrt(rms / MAX_METER_RMS));
}

/**
 * Converts raw frame RMS to a percentage [0, 100] with 2-decimal precision.
 */
export function rmsToMeterPercent(rms: number): number {
  return Number((rmsToNormalized(rms) * 100).toFixed(2));
}

/**
 * Clamps a VAD threshold into [MIN_SAFE_THRESHOLD_RMS, MAX_SAFE_THRESHOLD_RMS]
 * so noisy calibrations or spikes never push the threshold near clipping ceiling.
 */
export function clampVadThreshold(thresholdRms: number): number {
  if (!Number.isFinite(thresholdRms) || thresholdRms <= 0) {
    return MIN_SAFE_THRESHOLD_RMS;
  }
  return Math.min(
    MAX_SAFE_THRESHOLD_RMS,
    Math.max(MIN_SAFE_THRESHOLD_RMS, thresholdRms),
  );
}

function medianOf(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid];
  }
  return (sorted[mid - 1] + sorted[mid]) * 0.5;
}

/**
 * Computes sustained median vocal energy and a safely clamped running threshold
 * anchored cleanly between ambient noise floor and sustained vocal level.
 */
export function computeCalibratedThreshold(
  noiseFloor: number,
  vocalSamples: number[],
): { threshold: number; sustainedVocal: number } {
  const safeNoise = Number.isFinite(noiseFloor) ? Math.max(0.004, noiseFloor) : 0.008;

  // Prefer active vocal frames above noise floor so leading/trailing pauses don't skew median down,
  // while using median (p50) rather than p75/peak so brief loud transients don't skew threshold up.
  const activeVocalFrames = vocalSamples.filter(
    (s) => Number.isFinite(s) && s > safeNoise * 1.15,
  );
  const samplePool = activeVocalFrames.length >= 5 ? activeVocalFrames : vocalSamples;
  const sustainedVocal = medianOf(samplePool.filter((s) => Number.isFinite(s) && s >= 0));

  const ambientCandidate = Math.max(safeNoise * 2.0, safeNoise + 0.015);
  let rawThreshold = ambientCandidate;

  if (sustainedVocal > safeNoise * 1.25) {
    const vocalMidpoint = safeNoise + (sustainedVocal - safeNoise) * 0.45;
    rawThreshold = Math.min(
      ambientCandidate,
      Math.max(safeNoise * 1.25, vocalMidpoint),
    );
  }

  return {
    threshold: Number(clampVadThreshold(rawThreshold).toFixed(5)),
    sustainedVocal,
  };
}
