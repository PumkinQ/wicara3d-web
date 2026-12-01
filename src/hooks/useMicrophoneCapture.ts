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
  const startSeqRef = useRef(0);

  const cleanupAudioNodes = useCallback(() => {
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
  }, []);

  const stopMic = useCallback(() => {
    startSeqRef.current += 1;
    cleanupAudioNodes();
    isStartingRef.current = false;
    setStatus("idle");
    setErrorMessage(null);
  }, [cleanupAudioNodes]);

  const startMic = useCallback(async (): Promise<boolean> => {
    if (typeof window === "undefined" || !navigator?.mediaDevices?.getUserMedia) {
      setStatus("error");
      setErrorMessage("Browser tidak mendukung akses mikrofon (MediaDevices API).");
      return false;
    }

    if (isStartingRef.current) return false;
    isStartingRef.current = true;
    const currentSeq = ++startSeqRef.current;

    cleanupAudioNodes();
    setStatus("requesting");
    setErrorMessage(null);

    let localStream: MediaStream | null = null;
    let localCtx: AudioContext | null = null;

    try {
      try {
        localStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: { ideal: 1 },
            echoCancellation: true,
            noiseSuppression: false,
            autoGainControl: false,
          },
        });
      } catch {
        try {
          // Pertahankan autoGainControl: false meski device menolak constraint channelCount
          localStream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: false,
              autoGainControl: false,
            },
          });
        } catch {
          // Fallback terakhir ke constraint standar
          localStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        }
      }

      if (startSeqRef.current !== currentSeq) {
        localStream.getTracks().forEach((track) => track.stop());
        return false;
      }
      streamRef.current = localStream;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

      try {
        localCtx = new AudioCtx({ sampleRate: TARGET_SAMPLE_RATE });
      } catch {
        localCtx = new AudioCtx();
      }
      if (localCtx.state === "suspended") {
        await localCtx.resume();
      }

      if (startSeqRef.current !== currentSeq) {
        localStream.getTracks().forEach((track) => track.stop());
        if (localCtx.state !== "closed") void localCtx.close();
        return false;
      }
      audioCtxRef.current = localCtx;
      setActualSampleRate(localCtx.sampleRate);

      const source = localCtx.createMediaStreamSource(localStream);
      sourceRef.current = source;

      // Gain node 0 agar suara mikrofon tidak diputar balik ke speaker (cegah feedback)
      const muteGain = localCtx.createGain();
      muteGain.gain.value = 0;
      muteGainRef.current = muteGain;

      const ctxRef = localCtx;
      const emitFrame = (rawSamples: Float32Array) => {
        const samples16k = downsampleTo16k(rawSamples, ctxRef.sampleRate);
        onAudioFrameRef.current(samples16k, performance.now());
      };

      if (localCtx.audioWorklet && typeof Blob !== "undefined") {
        const blob = new Blob([WORKLET_PROCESSOR_CODE], {
          type: "application/javascript",
        });
        const workletUrl = URL.createObjectURL(blob);
        try {
          await localCtx.audioWorklet.addModule(workletUrl);
          if (startSeqRef.current !== currentSeq) {
            source.disconnect();
            muteGain.disconnect();
            localStream.getTracks().forEach((track) => track.stop());
            if (localCtx.state !== "closed") void localCtx.close();
            return false;
          }
          const workletNode = new AudioWorkletNode(localCtx, "wicara-mic-processor");
          workletNode.port.onmessage = (event: MessageEvent<Float32Array>) => {
            if (event.data) emitFrame(event.data);
          };
          source.connect(workletNode);
          workletNode.connect(muteGain);
          muteGain.connect(localCtx.destination);
          workletNodeRef.current = workletNode;
        } finally {
          URL.revokeObjectURL(workletUrl);
        }
      } else {
        // Fallback ScriptProcessorNode jika AudioWorklet tidak tersedia
        const scriptNode = localCtx.createScriptProcessor(1024, 1, 1);
        scriptNode.onaudioprocess = (ev) => {
          const inputData = ev.inputBuffer.getChannelData(0);
          emitFrame(new Float32Array(inputData));
        };
        source.connect(scriptNode);
        scriptNode.connect(muteGain);
        muteGain.connect(localCtx.destination);
        scriptNodeRef.current = scriptNode;
      }

      setStatus("ready");
      isStartingRef.current = false;
      return true;
    } catch (err) {
      if (startSeqRef.current !== currentSeq) {
        if (localStream) localStream.getTracks().forEach((track) => track.stop());
        if (localCtx && localCtx.state !== "closed") void localCtx.close();
        return false;
      }
      cleanupAudioNodes();
      isStartingRef.current = false;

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
      return false;
    }
  }, [cleanupAudioNodes]);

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
