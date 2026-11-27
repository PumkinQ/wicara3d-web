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
  Trophy,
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
      <main className="min-h-screen w-full bg-[#F6F3EB] flex items-center justify-center p-6">
        <div className="px-6 py-4 rounded-[24px] bg-[#FFFDF9]/85 backdrop-blur-md border border-white/60 shadow-[0_20px_50px_rgba(28,25,23,0.12)] font-bold text-[#1C1917]">
          Memuat jurnal perjalanan...
        </div>
      </main>
    );
  }

  const st = data.current_session_statistics ?? data.statistics;
  const breathSegments = st.breath_segments_seconds ?? [];
  const maxSegmentValue = Math.max(1, ...breathSegments);

  return (
    <main className="relative min-h-screen w-full bg-[#F6F3EB] text-[#1C1917] p-4 sm:p-8 flex flex-col items-center gap-6 select-none overflow-x-hidden">
      {/* Pencahayaan radial atmosferik hangat */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(ellipse_at_top_left,#E0F2FE_0%,transparent_55%),radial-gradient(ellipse_at_bottom_right,#FDE68A_0%,transparent_50%)] opacity-60"
      />

      {/* Top Bar */}
      <header className="w-full max-w-4xl flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="flex items-center gap-2 px-4 py-2 rounded-2xl bg-[#FFFDF9]/85 hover:bg-[#FFFDF9] backdrop-blur-md text-[#1C1917] font-bold text-sm border border-white/60 shadow-[0_8px_20px_rgba(28,25,23,0.08)] hover:scale-[1.02] active:scale-[0.98] transition-all"
          >
            <ArrowLeft className="w-4 h-4 text-[#059669]" />
            <span>Menu Utama</span>
          </Link>

          <span className="hidden sm:inline-block font-[family-name:var(--font-fredoka)] font-bold text-xl tracking-tight text-[#1C1917]">
            WICARA<span className="text-[#0284C7]">3D</span>
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-2 px-4 py-2 rounded-2xl bg-[#FFFDF9]/85 backdrop-blur-md border border-white/60 shadow-[0_8px_20px_rgba(28,25,23,0.08)]">
            {Array.from({ length: 3 }).map((_, i) => (
              <Heart
                key={i}
                className={`w-4 h-4 sm:w-5 sm:h-5 ${
                  i < lives
                    ? "fill-rose-500 text-rose-500"
                    : "fill-stone-300/60 text-stone-400/60"
                }`}
              />
            ))}
            <span className="font-mono font-bold text-xs sm:text-sm text-[#1C1917] ml-0.5">
              {lives}/3
            </span>
          </div>

          <div className="flex items-center gap-2 px-4 py-2 rounded-2xl bg-[#FFFDF9]/85 backdrop-blur-md border border-white/60 shadow-[0_8px_20px_rgba(28,25,23,0.08)]">
            <Trophy className="w-4 h-4 sm:w-5 sm:h-5 text-amber-500 fill-amber-400" />
            <span className="font-mono font-bold text-xs sm:text-sm text-[#1C1917]">
              {highScore} PTS
            </span>
          </div>
        </div>
      </header>

      {/* Main Cozy Glass Clinical Report Card */}
      <section className="w-full max-w-4xl bg-[#FFFDF9]/85 backdrop-blur-md border border-white/60 shadow-[0_20px_50px_rgba(28,25,23,0.12)] rounded-[28px] p-6 sm:p-8 flex flex-col gap-6">
        {/* Title & High Score Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-200/70 pb-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#059669]">
              Ringkasan Sesi Terakhir
            </span>
            <h1 className="font-[family-name:var(--font-fredoka)] text-2xl sm:text-3xl font-bold text-[#1C1917] mt-0.5">
              Jurnal Perjalanan &amp; Evaluasi Klinis
            </h1>
            <p className="text-xs text-stone-500 font-medium mt-1">
              Tanggal Sesi: {new Date(st.session_id).toLocaleString("id-ID")} &bull;
              Status:{" "}
              <span className="uppercase font-bold text-[#1C1917]">
                {st.end_reason === "game_over"
                  ? "Nyawa Habis"
                  : st.end_reason === "stopped"
                    ? "Selesai"
                    : "Berlangsung"}
              </span>
            </p>
          </div>

          <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-white/75 border border-white/80 shadow-sm self-start">
            <Trophy className="w-5 h-5 text-amber-500 fill-amber-400" />
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                Rekor Tertinggi
              </div>
              <div className="font-mono font-extrabold text-[#1C1917] text-base">
                {highScore} PTS
              </div>
            </div>
          </div>
        </div>

        {/* 4 Metrik Utama Terpadu */}
        <div className="rounded-2xl bg-white/75 border border-white/80 grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-stone-200/70">
          <div className="p-4 flex flex-col gap-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
              Skor Akhir
            </span>
            <span className="font-[family-name:var(--font-fredoka)] text-2xl font-bold text-[#1C1917]">
              {st.final_score} PTS
            </span>
            <span className="text-xs font-medium text-stone-500">
              {st.obstacles_cleared} gerbang dilewati
            </span>
          </div>

          <div className="p-4 flex flex-col gap-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
              Napas Maksimal
            </span>
            <span className="font-[family-name:var(--font-fredoka)] text-2xl font-bold text-[#059669]">
              {summary.maxBreathSeconds.toFixed(1)}d
            </span>
            <span className="text-xs font-medium text-stone-500">
              Rata-rata {summary.averageBreathSeconds.toFixed(1)} detik
            </span>
          </div>

          <div className="p-4 flex flex-col gap-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
              Akurasi Total
            </span>
            <span className="font-[family-name:var(--font-fredoka)] text-2xl font-bold text-[#0284C7]">
              {summary.overallAccuracyPercent}%
            </span>
            <span className="text-xs font-medium text-stone-500">
              4 suku kata target
            </span>
          </div>

          <div className="p-4 flex flex-col gap-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
              Durasi Latihan
            </span>
            <span className="font-[family-name:var(--font-fredoka)] text-xl font-bold text-[#1C1917]">
              {summary.totalPlayTimeFormatted}
            </span>
            <span className="text-xs font-medium text-stone-500">
              {breathSegments.length} tarikan napas
            </span>
          </div>
        </div>

        {/* Charts Container (Solid & Tajam untuk Capture PDF) */}
        <div
          ref={chartSectionRef}
          className="grid grid-cols-1 md:grid-cols-2 gap-5 p-5 rounded-2xl bg-white print:bg-white border border-stone-200"
        >
          {/* Grafik Durasi Napas */}
          <div className="flex flex-col gap-3">
            <div>
              <h2 className="text-base font-bold text-[#1C1917]">
                Grafik Durasi Kestabilan Napas
              </h2>
              <p className="text-xs text-stone-500 font-medium">
                Durasi setiap tarikan napas stabil saat berlari (detik)
              </p>
            </div>

            {breathSegments.length === 0 ? (
              <div className="h-44 rounded-2xl bg-stone-50 border border-dashed border-stone-300 flex items-center justify-center text-xs font-medium text-stone-400">
                Belum ada segmen napas terekam pada sesi ini.
              </div>
            ) : (
              <div className="h-44 p-3 rounded-2xl bg-stone-50 border border-stone-200/80 flex items-end gap-2 overflow-x-auto">
                {breathSegments.map((sec, idx) => {
                  const heightPct = Math.max(
                    12,
                    Math.round((sec / maxSegmentValue) * 100),
                  );
                  return (
                    <div
                      key={idx}
                      className="flex flex-col items-center justify-end h-full min-w-[28px] flex-1 gap-1"
                    >
                      <span className="text-[10px] font-mono font-bold text-[#059669]">
                        {sec.toFixed(1)}s
                      </span>
                      <div
                        className="w-full max-w-[32px] rounded-t-lg bg-gradient-to-t from-[#059669] to-[#34D399] transition-all"
                        style={{ height: `${heightPct}%` }}
                      />
                      <span className="text-[10px] font-semibold text-stone-400">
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
              <h2 className="text-base font-bold text-[#1C1917]">
                Akurasi Suku Kata (BU, MA, PA, TI)
              </h2>
              <p className="text-xs text-stone-500 font-medium">
                Diurutkan dari akurasi terendah untuk prioritas latihan
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-stone-50 border border-stone-200/80 flex flex-col gap-3">
              {summary.phonemeChartData.map((item) => {
                const barColor =
                  item.attempts === 0
                    ? "bg-stone-300"
                    : item.accuracy >= 80
                      ? "bg-[#10B981]"
                      : item.accuracy >= 50
                        ? "bg-amber-500"
                        : "bg-rose-500";
                return (
                  <div key={item.phoneme} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-[#1C1917]">
                        {item.label}{" "}
                        <span className="text-[11px] font-medium text-stone-500">
                          ({item.status})
                        </span>
                      </span>
                      <span className="font-mono text-[#1C1917]">
                        {item.accuracy}% ({item.success}/{item.attempts})
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-stone-200/80 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${barColor} transition-all`}
                        style={{
                          width: `${
                            item.attempts > 0 ? Math.max(4, item.accuracy) : 0
                          }%`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Export PDF Section & Play Again */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-4 pt-4 border-t border-stone-200/70">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3 flex-1">
            <div className="flex flex-col gap-1.5 flex-1 max-w-xs">
              <label
                htmlFor="patient-name"
                className="text-xs font-bold text-[#1C1917]"
              >
                Nama Pasien (Opsional untuk PDF)
              </label>
              <input
                id="patient-name"
                type="text"
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                placeholder="Contoh: Budi Santoso"
                className="px-3.5 py-2.5 rounded-xl border border-stone-200 focus:border-[#0284C7] outline-none text-sm font-medium text-[#1C1917] bg-white"
              />
            </div>

            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isExporting}
              className="py-2.5 px-5 rounded-2xl bg-gradient-to-b from-[#38BDF8] to-[#0284C7] disabled:opacity-60 text-white font-bold text-sm shadow-[inset_0_2px_1px_rgba(255,255,255,0.4),0_6px_16px_rgba(2,132,199,0.28)] hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer"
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
              className="py-3 px-6 rounded-2xl bg-gradient-to-b from-[#34D399] to-[#059669] text-white font-extrabold text-base shadow-[inset_0_2px_1px_rgba(255,255,255,0.4),0_8px_20px_rgba(5,150,105,0.35)] hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 flex items-center justify-center gap-2"
            >
              <Play className="w-5 h-5 fill-white" />
              <span>Main Lagi</span>
            </Link>
          ) : (
            <div className="py-2.5 px-4 rounded-2xl bg-rose-50/90 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
              <Lock className="w-4 h-4" />
              <span className="flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                Pulih +1 nyawa dlm {cooldownLabel}
              </span>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
