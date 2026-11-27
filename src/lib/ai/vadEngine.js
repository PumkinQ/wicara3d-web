export class VADEngine {
  constructor(options = {}) {
    this.sampleRate = options.sampleRate || 16000;
    this.minThreshold = options.minThreshold || 0.015;
    this.noiseMultiplier = options.noiseMultiplier || 2.5;
    this.maxVocalZcr = options.maxVocalZcr || 0.30; // Suara vokal manusia umumnya < 0.25
    this.hangoverMs = options.hangoverMs || 180;    // Toleransi jeda mikro agar karakter tidak patah-patah

    this.noiseFloor = 0.008;
    this.threshold = 0.025;
    this.isCalibrating = false;
    this.calibrationSamples = [];

    this.isVoiceActive = false;
    this.lastActiveTime = 0;
    this.voiceStartTime = 0;
    this.stableDurationMs = 0;
    this.maxStableDurationMs = 0;
  }

  // Hitung RMS Energy & Zero-Crossing Rate dari satu frame audio
  static analyzeFrame(samples) {
    let sumSq = 0;
    let zeroCrossings = 0;

    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      sumSq += s * s;
      if (i > 0 && ((samples[i - 1] >= 0 && s < 0) || (samples[i - 1] < 0 && s >= 0))) {
        zeroCrossings++;
      }
    }

    const rms = Math.sqrt(sumSq / samples.length);
    const zcr = samples.length > 1 ? zeroCrossings / (samples.length - 1) : 0;
    return { rms, zcr };
  }

  startCalibration() {
    this.isCalibrating = true;
    this.calibrationSamples = [];
  }

  finishCalibration() {
    this.isCalibrating = false;
    if (this.calibrationSamples.length === 0) return this.getStatus();

    const sorted = [...this.calibrationSamples].sort((a, b) => a - b);
    // Ambil persentil ke-75 agar tahan terhadap bunyi klik sesaat saat kalibrasi
    const p75 = sorted[Math.floor(sorted.length * 0.75)];

    this.noiseFloor = Math.max(p75, 0.004);
    this.threshold = Math.max(
      this.noiseFloor * this.noiseMultiplier,
      this.noiseFloor + this.minThreshold
    );

    return {
      noiseFloor: this.noiseFloor,
      threshold: this.threshold,
    };
  }

  // Dipanggil setiap kali frame baru masuk dari mikrofon
  processFrame(samples, nowMs = performance.now()) {
    const { rms, zcr } = VADEngine.analyzeFrame(samples);

    if (this.isCalibrating) {
      this.calibrationSamples.push(rms);
      return {
        isCalibrating: true,
        rms,
        zcr,
        isRunning: false,
        stableDurationMs: 0,
      };
    }

    // Validasi suara vokal: energi di atas threshold DAN bukan desisan noise (ZCR rendah)
    const isVocalFrame = rms >= this.threshold && zcr <= this.maxVocalZcr;

    if (isVocalFrame) {
      if (!this.isVoiceActive) {
        this.isVoiceActive = true;
        this.voiceStartTime = nowMs;
      }
      this.lastActiveTime = nowMs;
      this.stableDurationMs = nowMs - this.voiceStartTime;
      if (this.stableDurationMs > this.maxStableDurationMs) {
        this.maxStableDurationMs = this.stableDurationMs;
      }
    } else if (this.isVoiceActive && nowMs - this.lastActiveTime > this.hangoverMs) {
      this.isVoiceActive = false;
      this.stableDurationMs = 0;
    }

    return {
      isCalibrating: false,
      rms,
      zcr,
      threshold: this.threshold,
      isRunning: this.isVoiceActive,
      stableDurationMs: this.stableDurationMs,
      maxStableDurationMs: this.maxStableDurationMs,
    };
  }

  getStatus() {
    return {
      noiseFloor: this.noiseFloor,
      threshold: this.threshold,
      maxStableDurationMs: this.maxStableDurationMs,
    };
  }
}