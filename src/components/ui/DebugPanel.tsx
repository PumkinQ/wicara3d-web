"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronUp, Plus, CheckCircle2, XCircle, FastForward, Wrench } from "lucide-react";
import type { Season } from "@/types/gameplay";

interface DebugPanelProps {
  score: number;
  season: Season;
  intensityLevel: number;
  onAddScore: (amount: number) => void;
  onSimulateCorrect: () => void;
  onSimulateIncorrect: () => void;
  onInstantSpawn: () => void;
}

export function DebugPanel({
  score,
  season,
  intensityLevel,
  onAddScore,
  onSimulateCorrect,
  onSimulateIncorrect,
  onInstantSpawn,
}: DebugPanelProps) {
  // Collapsed by default per Phase 4A requirement
  const [isCollapsed, setIsCollapsed] = useState(true);

  return (
    <aside aria-label="Wicara3D Debug Tools" className="fixed bottom-4 right-4 z-30 select-none font-sans">
      <div className="bg-white/95 backdrop-blur-md rounded-2xl shadow-2xl border-2 border-sky-300 overflow-hidden w-64 text-sky-950 transition-all">
        {/* Header toggle */}
        <button
          type="button"
          onClick={() => setIsCollapsed((v) => !v)}
          className="w-full flex items-center justify-between px-3.5 py-2.5 bg-sky-100/80 hover:bg-sky-200/80 transition-colors text-left"
        >
          <div className="flex items-center gap-2">
            <Wrench className="w-4 h-4 text-sky-700" />
            <span className="font-extrabold text-xs uppercase tracking-wider text-sky-900">
              Debug Simulator
            </span>
          </div>
          {isCollapsed ? (
            <ChevronUp className="w-4 h-4 text-sky-700" />
          ) : (
            <ChevronDown className="w-4 h-4 text-sky-700" />
          )}
        </button>

        {!isCollapsed && (
          <div className="p-3 flex flex-col gap-2.5 text-xs">
            {/* Live stats summary */}
            <div className="grid grid-cols-2 gap-1.5 p-2 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 font-semibold">
              <div>
                Skor: <span className="font-mono font-black text-amber-600">{score}</span>
              </div>
              <div>
                Musim:{" "}
                <span className="font-black capitalize">
                  {season === "cerah" ? "☀️ Cerah" : season === "hujan" ? "🌧️ Hujan" : "❄️ Salju"}
                </span>
              </div>
              <div className="col-span-2">
                Intensitas: <span className="font-mono font-bold">Lv {intensityLevel}</span>
              </div>
            </div>

            {/* Test buttons */}
            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => onAddScore(500)}
                className="w-full py-2 px-3 rounded-xl bg-amber-400 hover:bg-amber-500 active:scale-95 text-sky-950 font-black shadow-xs transition-all flex items-center justify-center gap-1.5 border border-amber-500"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+500 Poin (Ganti Musim)</span>
              </button>

              <button
                type="button"
                onClick={onInstantSpawn}
                className="w-full py-2 px-3 rounded-xl bg-indigo-500 hover:bg-indigo-600 active:scale-95 text-white font-extrabold shadow-xs transition-all flex items-center justify-center gap-1.5 border border-indigo-400"
              >
                <FastForward className="w-3.5 h-3.5" />
                <span>Bawa Rintangan Dekat</span>
              </button>

              <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={onSimulateCorrect}
                  className="py-2 px-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 active:scale-95 text-white font-black shadow-xs transition-all flex items-center justify-center gap-1"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Simulasi Benar</span>
                </button>

                <button
                  type="button"
                  onClick={onSimulateIncorrect}
                  className="py-2 px-2 rounded-xl bg-rose-500 hover:bg-rose-600 active:scale-95 text-white font-black shadow-xs transition-all flex items-center justify-center gap-1"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Simulasi Salah</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
