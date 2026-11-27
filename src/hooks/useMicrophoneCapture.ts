"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type MicStatus = "idle" | "requesting" | "ready" | "denied" | "error";

export interface UseMicrophoneCaptureOptions {
  onAudioFrame: (samples16k: Float32Array, nowMs: number) => void;
}

const TARGET_SAMPLE_RATE = 16000;

/** Resample mono Float32Array dari sampleRate native browser ke 16.000 Hz. */
export function downsampleTo16k(
  input: Float32Array,
  inputSampleRate: number,
): Float32Array {
  if (inputSampleRate === TARGET_SAMPLE_RATE || input.length === 0) {
    return input;
  }
  const ratio = inputSampleRate / TARGET_SAMPLE_RATE;
  const outputLength = Math.max(1, Math.floor(input.length / ratio));
  const output = new Float32Array(outputLength);

  for (let i = 0; i < outputLength; i++) {
    const srcPos = i * ratio;
    const idx = Math.floor(srcPos);
    const frac = srcPos - idx;
    const s0 = input[idx] ?? 0;
    const s1 = input[Math.min(idx + 1, input.length - 1)] ?? s0;
    output[i] = s0 + (s1 - s0) * frac;
  }
  return output;
}

const WORKLET_PROCESSOR_CODE = `
class WicaraMicProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._buffer = new Float32Array(512);
    this._offset = 0;
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0]) return true;
    const channel = input[0];

    for (let i = 0; i < channel.length; i++) {
      this._buffer[this._offset++] = channel[i];
      if (this._offset >= this._buffer.length) {
        this.port.postMessage(this._buffer.slice());
        this._offset = 0;
      }
    }
    return true;
  }
}
registerProcessor("wicara-mic-processor", WicaraMicProcessor);
`;

export function useMicrophoneCapture({ onAudioFrame }: UseMicrophoneCaptureOptions) {
  const [status, setStatus] = useState<MicStatus>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [actualSampleRate, setActualSampleRate] = useState<number>(TARGET_SAMPLE_RATE);

  const onAudioFrameRef = useRef(onAudioFrame);
  useEffect(() => {
    onAudioFrameRef.current = onAudioFrame;
  }, [onAudioFrame]);

  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const scriptNodeRef = useRef<ScriptProcessorNode | null>(null);
  const muteGainRef = useRef<GainNode | null>(null);
  const isStartingRef = useRef(false);

  const stopMic = useCallback(() => {
    try {
      if (workletNodeRef.current) {
        workletNodeRef.current.port.onmessage = null;
        workletNodeRef.current.disconnect();
        workletNodeRef.current = null;
      }
      if (scriptNodeRef.current) {
        scriptNodeRef.current.onaudioprocess = null;
        scriptNodeRef.current.disconnect();
        scriptNodeRef.current = null;
      }
      if (sourceRef.current) {
        sourceRef.current.disconnect();
        sourceRef.current = null;
      }
      if (muteGainRef.current) {
        muteGainRef.current.disconnect();
        muteGainRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
      if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
        void audioCtxRef.current.close();
        audioCtxRef.current = null;
      }
    } catch {
      // Abaikan error pembersihan saat unmount
    }
    isStartingRef.current = false;
  }, []);

  const startMic = useCallback(async (): Promise<boolean> => {
    if (typeof window === "undefined" || !navigator?.mediaDevices?.getUserMedia) {
      setStatus("error");
      setErrorMessage("Browser tidak mendukung akses mikrofon (MediaDevices API).");
      return false;
    }

    if (isStartingRef.current) return false;
    isStartingRef.current = true;
    stopMic();
    setStatus("requesting");
    setErrorMessage(null);

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            echoCancellation: true,
            noiseSuppression: false,
            autoGainControl: false,
          },
        });
      } catch {
        // Fallback ke constraint standar jika device menolak constraint khusus
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      }
      streamRef.current = stream;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

      let ctx: AudioContext;
      try {
        ctx = new AudioCtx({ sampleRate: TARGET_SAMPLE_RATE });
      } catch {
        ctx = new AudioCtx();
      }
      if (ctx.state === "suspended") {
        await ctx.resume();
      }
      audioCtxRef.current = ctx;
      setActualSampleRate(ctx.sampleRate);

      const source = ctx.createMediaStreamSource(stream);
      sourceRef.current = source;

      // Gain node 0 agar suara mikrofon tidak diputar balik ke speaker (cegah feedback)
      const muteGain = ctx.createGain();
      muteGain.gain.value = 0;
      muteGainRef.current = muteGain;

      const emitFrame = (rawSamples: Float32Array) => {
        const samples16k = downsampleTo16k(rawSamples, ctx.sampleRate);
        onAudioFrameRef.current(samples16k, performance.now());
      };

      if (ctx.audioWorklet && typeof Blob !== "undefined") {
        const blob = new Blob([WORKLET_PROCESSOR_CODE], {
          type: "application/javascript",
        });
        const workletUrl = URL.createObjectURL(blob);
        try {
          await ctx.audioWorklet.addModule(workletUrl);
          const workletNode = new AudioWorkletNode(ctx, "wicara-mic-processor");
          workletNode.port.onmessage = (event: MessageEvent<Float32Array>) => {
            if (event.data) emitFrame(event.data);
          };
          source.connect(workletNode);
          workletNode.connect(muteGain);
          muteGain.connect(ctx.destination);
          workletNodeRef.current = workletNode;
        } finally {
          URL.revokeObjectURL(workletUrl);
        }
      } else {
        // Fallback ScriptProcessorNode jika AudioWorklet tidak tersedia
        const scriptNode = ctx.createScriptProcessor(1024, 1, 1);
        scriptNode.onaudioprocess = (ev) => {
          const inputData = ev.inputBuffer.getChannelData(0);
          emitFrame(new Float32Array(inputData));
        };
        source.connect(scriptNode);
        scriptNode.connect(muteGain);
        muteGain.connect(ctx.destination);
        scriptNodeRef.current = scriptNode;
      }

      setStatus("ready");
      isStartingRef.current = false;
      return true;
    } catch (err) {
      stopMic();
      const domErr = err as DOMException | undefined;
      if (
        domErr?.name === "NotAllowedError" ||
        domErr?.name === "PermissionDeniedError"
      ) {
        setStatus("denied");
        setErrorMessage(
          "Izin mikrofon ditolak. Silakan izinkan akses mikrofon pada pengaturan browser Anda lalu coba lagi.",
        );
      } else if (domErr?.name === "NotFoundError") {
        setStatus("error");
        setErrorMessage("Perangkat mikrofon tidak ditemukan. Pastikan mikrofon terhubung.");
      } else {
        setStatus("error");
        setErrorMessage(
          domErr?.message || "Gagal mengakses mikrofon. Pastikan menggunakan HTTPS atau localhost.",
        );
      }
      isStartingRef.current = false;
      return false;
    }
  }, [stopMic]);

  // Pastikan seluruh stream & AudioContext dibersihkan saat komponen unmount
  useEffect(() => {
    return () => {
      stopMic();
    };
  }, [stopMic]);

  return {
    status,
    errorMessage,
    sampleRate: actualSampleRate,
    startMic,
    stopMic,
  };
}
