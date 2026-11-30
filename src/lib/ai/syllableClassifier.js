export class SyllableClassifier {
  constructor(tfInstance = globalThis.tf) {
    if (!tfInstance) {
      throw new Error("TensorFlow.js belum dimuat.");
    }
    this.tf = tfInstance;
    this.model = null;
    this.config = null;
    this.melWeightMatrix = null;
  }

  async load(modelBasePath = "./models") {
    const [cfgRes, melRes] = await Promise.all([
      fetch(`${modelBasePath}/preprocess_config.json`),
      fetch(`${modelBasePath}/mel_weight_matrix.json`),
    ]);

    if (!cfgRes.ok || !melRes.ok) {
      throw new Error("Gagal memuat file konfigurasi atau mel_weight_matrix.json.");
    }

    this.config = await cfgRes.json();
    const melJson = await melRes.json();

    // Simpan matriks Mel (257 x 40) secara permanen di memori tensor
    this.melWeightMatrix = this.tf.tensor2d(melJson.data, melJson.shape, "float32");
    this.model = await this.tf.loadLayersModel(`${modelBasePath}/model.json`);

    // Warmup 1x agar shader WebGL terkompilasi sebelum pemain mulai bermain
    this.predictWaveform(new Float32Array(this.config.duration_samples), {
      autoGain: false,
    });

    return this.config;
  }

  // Standarkan potongan audio menjadi tepat 16.000 sampel (1 detik)
  static normalizeLength(samples, targetLen = 16000) {
    const out = new Float32Array(targetLen);
    if (samples.length >= targetLen) {
      out.set(samples.subarray(0, targetLen));
    } else {
      const padLeft = Math.floor((targetLen - samples.length) / 2);
      out.set(samples, padLeft);
    }
    return out;
  }

  // Hapus DC offset & naikkan volume suara lembut (seperti "ma" jarak normal) tanpa memperbesar hening
  static normalizeGain(
    samples,
    targetPeak = 0.85,
    minPeak = 0.015,
    minRms = 0.005,
    maxGain = 12.0
  ) {
    let mean = 0;
    for (let i = 0; i < samples.length; i++) {
      mean += samples[i];
    }
    mean /= samples.length;

    const centered = new Float32Array(samples.length);
    let peak = 0;
    let sumSq = 0;

    for (let i = 0; i < samples.length; i++) {
      const v = samples[i] - mean;
      centered[i] = v;
      const abs = Math.abs(v);
      if (abs > peak) peak = abs;
      sumSq += v * v;
    }

    const rms = Math.sqrt(sumSq / samples.length);
    if (peak < minPeak || rms < minRms || peak >= targetPeak) {
      return centered;
    }

    const gain = Math.min(targetPeak / peak, maxGain);
    for (let i = 0; i < centered.length; i++) {
      centered[i] = Math.max(-1, Math.min(1, centered[i] * gain));
    }
    return centered;
  }

  // Pusatkan suara suku kata tepat di tengah jendela 1 detik (menyamai distribusi training)
  static centerAroundPeak(samples, targetLen = 16000) {
    const hop = 256;
    const win = 1024;
    let maxEnergy = -1;
    let peakIdx = Math.floor(samples.length / 2);

    for (let i = 0; i + win <= samples.length; i += hop) {
      let sum = 0;
      for (let j = 0; j < win; j++) {
        const v = samples[i + j];
        sum += v * v;
      }
      if (sum > maxEnergy) {
        maxEnergy = sum;
        peakIdx = i + Math.floor(win / 2);
      }
    }

    const out = new Float32Array(targetLen);
    const startInSrc = peakIdx - Math.floor(targetLen / 2);

    for (let i = 0; i < targetLen; i++) {
      const srcIdx = startInSrc + i;
      if (srcIdx >= 0 && srcIdx < samples.length) {
        out[i] = samples[srcIdx];
      }
    }
    return out;
  }

  // Prediksi langsung dari Float32Array 16kHz Mono
  predictWaveform(rawSamples, options = {}) {
    if (!this.model || !this.config || !this.melWeightMatrix) {
      throw new Error("Model belum dimuat. Panggil load() terlebih dahulu.");
    }

    const { autoGain = true } = options;
    const tf = this.tf;

    let wav = SyllableClassifier.normalizeLength(
      rawSamples,
      this.config.duration_samples
    );
    if (autoGain) {
      wav = SyllableClassifier.normalizeGain(wav);
    }

    const t0 = performance.now();

    const probsArray = tf.tidy(() => {
      const signal = tf.tensor1d(wav, "float32");
      const stft = tf.signal.stft(
        signal,
        this.config.frame_length,
        this.config.frame_step,
        this.config.fft_length
      );
      const magnitudes = tf.abs(stft);
      const melSpec = tf.matMul(magnitudes, this.melWeightMatrix);
      const logMel = tf.log(tf.add(melSpec, 1e-6));
      const inputTensor = logMel.reshape(this.config.input_shape);

      const output = this.model.predict(inputTensor);
      return Array.from(output.dataSync());
    });

    const latencyMs = performance.now() - t0;
    const probabilities = {};
    let bestClass = this.config.classes[0];
    let bestScore = -1;

    this.config.classes.forEach((cls, idx) => {
      const score = probsArray[idx];
      probabilities[cls] = score;
      if (score > bestScore) {
        bestScore = score;
        bestClass = cls;
      }
    });

    // Threshold khusus per suku kata (bisa ditimpa dari preprocess_config.json)
    const defaultClassThresholds = {
      bu: 0.70,
      ma: 0.42,
      pa: 0.72,
      ti: 0.72,
    };
    const classThresholds = {
      ...defaultClassThresholds,
      ...(this.config.class_thresholds || {}),
    };

    // Tie-breaker aman untuk bunyi nasal "ma" yang hanya kalah tipis dari "lainnya"
    if (bestClass === "lainnya" && typeof probabilities.ma === "number") {
      const maThreshold = classThresholds.ma ?? 0.42;
      const maxOtherSpeech = Math.max(
        probabilities.bu ?? 0,
        probabilities.pa ?? 0,
        probabilities.ti ?? 0
      );
      if (
        probabilities.ma >= maThreshold &&
        probabilities.lainnya <= 0.58 &&
        probabilities.ma >= maxOtherSpeech * 2.5
      ) {
        bestClass = "ma";
        bestScore = probabilities.ma;
      }
    }

    const activeThreshold =
      classThresholds[bestClass] ?? this.config.confidence_threshold;

    const passedThreshold =
      bestClass !== "lainnya" && bestScore >= activeThreshold;

    return {
      predictedClass: bestClass,
      confidence: bestScore,
      thresholdUsed: activeThreshold,
      passedThreshold,
      probabilities,
      latencyMs,
    };
  }

  // Unit test otomatis: bandingkan output Python vs Browser pada verification_sample.json
  async verifyParity(sampleUrl = "./models/verification_sample.json") {
    const res = await fetch(sampleUrl);
    const sample = await res.json();
    const wav = new Float32Array(sample.waveform);
    const result = this.predictWaveform(wav, { autoGain: false });

    let maxDiff = 0;
    const comparison = this.config.classes.map((cls) => {
      const pyVal = sample.expected_probs[cls];
      const jsVal = result.probabilities[cls];
      const diff = Math.abs(pyVal - jsVal);
      if (diff > maxDiff) maxDiff = diff;
      return { cls, pyVal, jsVal, diff };
    });

    return {
      sourceFile: sample.source_file,
      trueLabel: sample.true_label,
      jsPredicted: result.predictedClass,
      latencyMs: result.latencyMs,
      maxDiff,
      isMatch: maxDiff < 0.01 && result.predictedClass === sample.true_label,
      comparison,
    };
  }
}