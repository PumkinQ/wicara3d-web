"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useGameState } from "@/hooks/useGameState";
import { getStatisticsSummary } from "@/lib/storage/helpers";
import { generateClinicalReport } from "@/lib/pdf/report";
import {
  ArrowLeft,
  Clock,
  FileDown,
  Heart,
  Lock,
  Play,
  Target,
  Trophy,
  Wind,
} from "lucide-react";

export default function StatisticsPage() {
  const { ready, data, lives, highScore, canPlay, cooldownLabel } = useGameState();
  const [patientName, setPatientName] = useState("");
  const [isExporting, setIsExporting] = useState(false);

  const chartSectionRef = useRef<HTMLDivElement>(null);

  const summary = useMemo(() => {
    if (!data) return null;
    return getStatisticsSummary(data);
  }, [data]);

  const handleDownloadPdf = async () => {
    if (!data || isExporting) return;
    setIsExporting(true);
    try {
      await generateClinicalReport(data, {
        patientName: patientName.trim() || undefined,
        chartElement: chartSectionRef.current,
      });
    } finally {
      setIsExporting(false);
    }
  };

  if (!ready || !data || !summary) {
    return (
      <main className="min-h-screen w-full bg-[#e9fbff] flex items-center justify-center p-6">
        <div className="p-6 rounded-2xl bg-white shadow-lg border-2 border-sky-200 font-bold text-sky-900">
          Memuat statistik sesi...
        </div>
      </main>
    );
  }

  const st = data.current_session_statistics ?? data.statistics;
  const breathSegments = st.breath_segments_seconds ?? [];
  const maxSegmentValue = Math.max(1, ...breathSegments);

  return (
    <main className="min-h-screen w-full bg-gradient-to-b from-[#87e8ff] via-[#c7f3ff] to-[#eefbff] p-4 sm:p-8 flex flex-col items-center gap-6">
      {/* Header Bar */}
      <header className="w-full max-w-4xl flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="flex items-center gap-2 px-4 py-2 rounded-2xl bg-white/95 hover:bg-white text-sky-900 font-bold shadow-md border-2 border-sky-200 transition-all hover:scale-105"
        >
          <ArrowLeft className="w-5 h-5 text-sky-600" />
          <span>Menu Utama</span>
        </Link>

        <div className="flex items-center gap-2 px-4 py-2 rounded-2xl bg-white/95 shadow-md border-2 border-rose-200">
          {Array.from({ length: 3 }).map((_, i) => (
            <Heart
              key={i}
              className={`w-5 h-5 ${
                i < lives
                  ? "fill-rose-500 text-rose-500"
                  : "fill-zinc-200 text-zinc-300"
              }`}
            />
          ))}
          <span className="font-mono font-black text-sky-950 text-sm ml-1">
            {lives}/3
          </span>
        </div>
      </header>

      {/* Main Content Container */}
      <section className="w-full max-w-4xl bg-white/95 rounded-3xl p-6 sm:p-8 shadow-2xl border-4 border-sky-200 flex flex-col gap-6">
        {/* Title & High Score */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-sky-100 pb-4">
          <div>
            <span className="text-xs font-black uppercase tracking-wider text-sky-700 bg-sky-100 px-3 py-1 rounded-full">
              Hasil Sesi Permainan Terakhir
            </span>
            <h1 className="text-2xl sm:text-3xl font-black text-sky-950 mt-2">
              Dashboard Statistik Klinis
            </h1>
            <p className="text-xs text-slate-500 font-semibold mt-0.5">
              ID Sesi: {new Date(st.session_id).toLocaleString("id-ID")} • Status:{" "}
              <span className="uppercase font-bold text-sky-800">
                {st.end_reason === "game_over"
                  ? "Nyawa Habis"
                  : st.end_reason === "stopped"
                    ? "Selesai"
                    : "Berlangsung"}
              </span>
            </p>
          </div>

          <div className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-amber-50 border-2 border-amber-300 self-start">
            <Trophy className="w-6 h-6 text-amber-500 fill-amber-400" />
            <div>
              <div className="text-[10px] font-bold uppercase text-amber-800">
                Rekor Tertinggi
              </div>
              <div className="font-mono font-black text-amber-700 text-lg">
                {highScore} PTS
              </div>
            </div>
          </div>
        </div>

        {/* Summary Metric Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-4 rounded-2xl bg-sky-50 border border-sky-200 flex flex-col gap-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-sky-700">
              <Target className="w-4 h-4" />
              <span>Skor Akhir</span>
            </div>
            <div className="text-2xl font-black font-mono text-sky-950">
              {st.final_score}
            </div>
            <div className="text-[11px] font-semibold text-sky-600">
              {st.obstacles_cleared} rintangan dilewati
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-col gap-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700">
              <Wind className="w-4 h-4" />
              <span>Napas Maksimal</span>
            </div>
            <div className="text-2xl font-black font-mono text-emerald-950">
              {summary.maxBreathSeconds.toFixed(1)}d
            </div>
            <div className="text-[11px] font-semibold text-emerald-700">
              Rata-rata: {summary.averageBreathSeconds.toFixed(1)} detik
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col gap-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-700">
              <Target className="w-4 h-4" />
              <span>Akurasi Total</span>
            </div>
            <div className="text-2xl font-black font-mono text-amber-950">
              {summary.overallAccuracyPercent}%
            </div>
            <div className="text-[11px] font-semibold text-amber-700">
              4 suku kata target
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-200 flex flex-col gap-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-700">
              <Clock className="w-4 h-4" />
              <span>Durasi Bermain</span>
            </div>
            <div className="text-lg sm:text-xl font-black text-indigo-950">
              {summary.totalPlayTimeFormatted}
            </div>
            <div className="text-[11px] font-semibold text-indigo-700">
              {breathSegments.length} segmen napas
            </div>
          </div>
        </div>

        {/* Charts Container (juga dipakai sebagai elemen capture PDF) */}
        <div ref={chartSectionRef} className="grid grid-cols-1 md:grid-cols-2 gap-5 p-4 rounded-2xl bg-white border border-slate-200">
          {/* Grafik Durasi Napas */}
          <div className="flex flex-col gap-3">
            <div>
              <h2 className="text-base font-black text-sky-950">
                Grafik Durasi Kestabilan Napas
              </h2>
              <p className="text-xs text-slate-500 font-medium">
                Durasi setiap tarikan napas stabil saat berlari (detik)
              </p>
            </div>

            {breathSegments.length === 0 ? (
              <div className="h-44 rounded-xl bg-slate-50 border border-dashed border-slate-300 flex items-center justify-center text-xs font-semibold text-slate-400">
                Belum ada segmen napas terekam pada sesi ini.
              </div>
            ) : (
              <div className="h-44 p-3 rounded-xl bg-sky-50/70 border border-sky-200 flex items-end gap-2 overflow-x-auto">
                {breathSegments.map((sec, idx) => {
                  const heightPct = Math.max(12, Math.round((sec / maxSegmentValue) * 100));
                  return (
                    <div
                      key={idx}
                      className="flex flex-col items-center justify-end h-full min-w-[28px] flex-1 gap-1"
                    >
                      <span className="text-[10px] font-mono font-bold text-sky-800">
                        {sec.toFixed(1)}s
                      </span>
                      <div
                        className="w-full max-w-[32px] rounded-t-lg bg-gradient-to-t from-sky-500 to-teal-400 transition-all"
                        style={{ height: `${heightPct}%` }}
                      />
                      <span className="text-[10px] font-bold text-slate-500">
                        #{idx + 1}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Grafik Akurasi Suku Kata */}
          <div className="flex flex-col gap-3">
            <div>
              <h2 className="text-base font-black text-sky-950">
                Grafik Akurasi Suku Kata (BU, MA, PA, TI)
              </h2>
              <p className="text-xs text-slate-500 font-medium">
                Diurutkan dari akurasi terendah (prioritas latihan)
              </p>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col gap-3">
              {summary.phonemeChartData.map((item) => {
                const barColor =
                  item.attempts === 0
                    ? "bg-slate-300"
                    : item.accuracy >= 80
                      ? "bg-emerald-500"
                      : item.accuracy >= 50
                        ? "bg-amber-500"
                        : "bg-rose-500";
                return (
                  <div key={item.phoneme} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-sky-950 font-black">
                        {item.label}{" "}
                        <span className="text-[11px] font-semibold text-slate-500">
                          ({item.status})
                        </span>
                      </span>
                      <span className="font-mono text-sky-900">
                        {item.accuracy}% ({item.success}/{item.attempts})
                      </span>
                    </div>
                    <div className="w-full h-3 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${barColor} transition-all`}
                        style={{ width: `${item.attempts > 0 ? Math.max(4, item.accuracy) : 0}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Export PDF Section & Play Again */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-4 pt-2 border-t border-sky-100">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3 flex-1">
            <div className="flex flex-col gap-1 flex-1 max-w-xs">
              <label
                htmlFor="patient-name"
                className="text-xs font-extrabold text-sky-900"
              >
                Nama Pasien (Opsional untuk PDF)
              </label>
              <input
                id="patient-name"
                type="text"
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                placeholder="Contoh: Budi Santoso"
                className="px-3.5 py-2.5 rounded-xl border-2 border-sky-200 focus:border-sky-500 outline-none text-sm font-semibold text-sky-950 bg-white"
              />
            </div>

            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isExporting}
              className="py-2.5 px-5 rounded-xl bg-sky-600 hover:bg-sky-700 active:scale-95 disabled:opacity-60 text-white font-black text-sm shadow-lg transition-all flex items-center justify-center gap-2"
            >
              <FileDown className="w-4 h-4" />
              <span>
                {isExporting
                  ? "Menyusun PDF..."
                  : "Unduh Laporan Klinis (PDF)"}
              </span>
            </button>
          </div>

          {canPlay ? (
            <Link
              href="/calibrate"
              className="py-3 px-6 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-105 active:scale-95 text-white font-black text-base shadow-lg border-2 border-emerald-300 transition-all flex items-center justify-center gap-2"
            >
              <Play className="w-5 h-5 fill-white" />
              <span>Main Lagi</span>
            </Link>
          ) : (
            <div className="py-2.5 px-4 rounded-2xl bg-rose-50 border-2 border-rose-300 text-rose-700 text-xs font-black flex items-center gap-2">
              <Lock className="w-4 h-4" />
              <span>Pulih +1 nyawa dlm {cooldownLabel}</span>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
