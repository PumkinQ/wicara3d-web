// src/lib/pdf/report.ts
// Generator laporan klinis PDF v1.2 (Infinity Run, sisi client).
// Library dimuat dinamis agar bundle awal tetap kecil & tahan terhadap warna oklch() Tailwind CSS v4.

import type { jsPDF } from "jspdf";
import { getStatisticsSummary, type PhonemeChartDatum } from "@/lib/storage/helpers";
import type { GameData, SessionEndReason } from "@/types/game";
import type { Season } from "@/types/gameplay";

export interface ReportOptions {
  patientName?: string;
  /** Elemen HTML grafik (mis. <div ref> pembungkus chart) untuk disematkan via html2canvas. */
  chartElement?: HTMLElement | null;
}

interface NativeChartLayout {
  startY: number;
  margin: number;
  pageWidth: number;
  pageHeight: number;
}

const formatEndReason = (reason: SessionEndReason): string => {
  switch (reason) {
    case "game_over":
      return "Nyawa Habis";
    case "stopped":
      return "Selesai";
    default:
      return "Berlangsung";
  }
};

const formatSeasonLabel = (season: Season): string => {
  switch (season) {
    case "hujan":
      return "Hujan";
    case "salju":
      return "Salju";
    default:
      return "Cerah";
  }
};

const formatSessionTimestamp = (iso: string): string => {
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return "-";
  return new Date(parsed).toLocaleString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const formatLocalIsoDate = (date = new Date()): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

/**
 * Fallback grafik batang vertikal native jsPDF untuk Durasi Kestabilan Napas per Segmen.
 * Mengembalikan posisi Y akhir agar grafik berikutnya bisa diletakkan tepat di bawahnya.
 */
function drawNativeBreathChart(
  doc: jsPDF,
  segments: number[],
  averageSeconds: number,
  { startY, margin, pageWidth, pageHeight }: NativeChartLayout,
): number {
  const MAX_BARS = 18;
  const headerHeight = 11;
  const plotHeight = 28;
  const footerHeight = 7;
  const totalHeight = segments.length > 0 ? headerHeight + plotHeight + footerHeight : 22;

  let y = startY;
  if (y + totalHeight > pageHeight - 16) {
    doc.addPage();
    y = margin;
  }

  // Judul grafik
  doc.setFont("helvetica", "bold").setFontSize(10).setTextColor(30);
  doc.text("Grafik Durasi Kestabilan Napas per Segmen", margin, y + 4);

  const startIdx = Math.max(0, segments.length - MAX_BARS);
  const visible = segments.slice(startIdx);

  doc.setFont("helvetica", "normal").setFontSize(7.5).setTextColor(110);
  const subtitle =
    segments.length === 0
      ? "Belum ada data segmen napas pada sesi ini"
      : segments.length > MAX_BARS
        ? `Menampilkan ${visible.length} segmen terakhir dari ${segments.length} segmen (satuan detik)`
        : `Total ${segments.length} segmen napas tercatat (satuan detik)`;
  doc.text(subtitle, margin, y + 9);

  if (visible.length === 0) {
    doc.setDrawColor(203, 213, 225);
    doc.setFillColor(248, 250, 252);
    doc.rect(margin, y + 11, pageWidth - 2 * margin, 9, "FD");
    doc.setFont("helvetica", "italic").setFontSize(8).setTextColor(100);
    doc.text(
      "Belum ada segmen napas yang tercatat pada sesi permainan ini.",
      pageWidth / 2,
      y + 16.8,
      { align: "center" },
    );
    return y + 22;
  }

  // Legenda garis rata-rata di baris header kanan agar tidak bertabrakan dengan nilai batang
  if (averageSeconds > 0) {
    doc.setFont("helvetica", "bold").setFontSize(7.5).setTextColor(180, 83, 9);
    doc.text(`--- Rata-rata: ${averageSeconds.toFixed(1)} dtk`, pageWidth - margin, y + 9, {
      align: "right",
    });
  }

  const yAxisW = 14;
  const plotX = margin + yAxisW;
  const plotY = y + headerHeight;
  const plotW = Math.max(60, pageWidth - 2 * margin - yAxisW);
  const maxVal = Math.max(1, ...visible, averageSeconds);
  const yMax = Math.ceil(maxVal * 1.15);

  const avgY =
    averageSeconds > 0 && averageSeconds <= yMax
      ? plotY + plotHeight - (averageSeconds / yMax) * plotHeight
      : null;

  // Grid horizontal (0%, 50%, 100%)
  const gridLevels = [0, 0.5, 1];
  for (const ratio of gridLevels) {
    const gy = plotY + plotHeight * (1 - ratio);
    doc.setDrawColor(226, 232, 240);
    doc.line(plotX, gy, plotX + plotW, gy);
    doc.setFont("helvetica", "normal").setFontSize(7).setTextColor(120);
    doc.text(`${(yMax * ratio).toFixed(1)}s`, plotX - 2, gy + 1.5, { align: "right" });
  }

  // Batang vertikal per segmen
  const slotW = plotW / visible.length;
  const barW = Math.min(10, Math.max(3, slotW * 0.62));

  visible.forEach((sec, idx) => {
    const barH = Math.max(1, (sec / yMax) * plotHeight);
    const bx = plotX + idx * slotW + (slotW - barW) / 2;
    const by = plotY + plotHeight - barH;

    doc.setFillColor(14, 116, 144);
    doc.rect(bx, by, barW, barH, "F");

    // Label durasi di atas batang (geser ke atas jika terlalu dekat garis rata-rata)
    let labelY = Math.max(plotY - 0.5, by - 1.2);
    if (avgY !== null && Math.abs(labelY - avgY) < 2.2) {
      labelY = Math.max(plotY - 1, labelY - 1.8);
    }
    doc.setFont("helvetica", "normal").setFontSize(6.5).setTextColor(30);
    doc.text(`${sec.toFixed(1)}`, bx + barW / 2, labelY, {
      align: "center",
    });

    // Label nomor segmen di bawah sumbu X
    doc.setFont("helvetica", "normal").setFontSize(6.5).setTextColor(100);
    doc.text(`#${startIdx + idx + 1}`, bx + barW / 2, plotY + plotHeight + 3.8, {
      align: "center",
    });
  });

  // Garis referensi rata-rata durasi napas (garis putus-putus amber tipis)
  if (avgY !== null) {
    doc.setDrawColor(217, 119, 6);
    doc.setLineDashPattern([2, 1.5], 0);
    doc.setLineWidth(0.35);
    doc.line(plotX, avgY, plotX + plotW, avgY);
    doc.setLineDashPattern([], 0);
    doc.setLineWidth(0.2);
  }

  // Garis dasar sumbu X
  doc.setDrawColor(148, 163, 184);
  doc.line(plotX, plotY + plotHeight, plotX + plotW, plotY + plotHeight);

  return plotY + plotHeight + footerHeight;
}

/**
 * Fallback grafik batang horizontal native jsPDF untuk Akurasi Pelafalan per Suku Kata.
 */
function drawNativeAccuracyChart(
  doc: jsPDF,
  items: PhonemeChartDatum[],
  { startY, margin, pageWidth, pageHeight }: NativeChartLayout,
): number {
  if (items.length === 0) return startY;

  const headerHeight = 11;
  const rowHeight = 7.2;
  const barHeight = 4.2;
  const axisHeight = 6;
  const totalHeight = headerHeight + items.length * rowHeight + axisHeight;

  let y = startY;
  if (y + totalHeight > pageHeight - 16) {
    doc.addPage();
    y = margin;
  }

  // Judul grafik
  doc.setFont("helvetica", "bold").setFontSize(10).setTextColor(30);
  doc.text("Grafik Akurasi Pelafalan per Suku Kata", margin, y + 4);
  doc.setFont("helvetica", "normal").setFontSize(7.5).setTextColor(110);
  doc.text("Urutan dari akurasi terendah (prioritas latihan) ke tertinggi", margin, y + 8.5);

  const labelColW = 16;
  const valueColW = 34;
  const barX = margin + labelColW + 2;
  const barMaxW = Math.max(40, pageWidth - 2 * margin - labelColW - valueColW - 4);

  let rowY = y + headerHeight;

  for (const item of items) {
    // Label suku kata
    doc.setFont("helvetica", "bold").setFontSize(8.5).setTextColor(30);
    doc.text(item.label, margin, rowY + 3.2);

    // Track bar (100%)
    doc.setFillColor(229, 231, 235);
    doc.rect(barX, rowY, barMaxW, barHeight, "F");

    // Filled bar sesuai persentase akurasi
    if (item.attempts > 0 && item.accuracy > 0) {
      const fillColor: [number, number, number] =
        item.accuracy >= 80
          ? [15, 118, 110]
          : item.accuracy >= 50
            ? [217, 119, 6]
            : [220, 38, 38];
      doc.setFillColor(...fillColor);
      doc.rect(barX, rowY, (barMaxW * item.accuracy) / 100, barHeight, "F");
    }

    // Nilai akurasi & jumlah percobaan (atau "Belum diuji" jika belum ada percobaan)
    if (item.attempts === 0) {
      doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(120);
      doc.text("Belum diuji", pageWidth - margin, rowY + 3.2, { align: "right" });
    } else {
      doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(55);
      doc.text(
        `${item.accuracy}% (${item.success}/${item.attempts})`,
        pageWidth - margin,
        rowY + 3.2,
        { align: "right" },
      );
    }

    rowY += rowHeight;
  }

  // Skala horizontal 0% - 50% - 100%
  doc.setDrawColor(203, 213, 225);
  doc.line(barX, rowY, barX + barMaxW, rowY);
  doc.setFont("helvetica", "normal").setFontSize(7).setTextColor(120);
  doc.text("0%", barX, rowY + 3.8);
  doc.text("50%", barX + barMaxW / 2, rowY + 3.8, { align: "center" });
  doc.text("100%", barX + barMaxW, rowY + 3.8, { align: "right" });

  return rowY + axisHeight;
}

export async function generateClinicalReport(
  data: GameData,
  { patientName, chartElement }: ReportOptions = {},
): Promise<void> {
  const [{ jsPDF: JsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);

  const doc = new JsPDF({ unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 15;
  const lastY = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  const THEME: [number, number, number] = [15, 118, 110];

  const summary = getStatisticsSummary(data);
  const session = data.current_session_statistics ?? data.statistics;
  const rawPlayTimeSeconds = Number.isFinite(session.play_time_seconds)
    ? session.play_time_seconds
    : 0;
  const playTimeDisplay =
    rawPlayTimeSeconds <= 0 &&
    summary.endReason === "in_progress" &&
    summary.breathSegmentsSeconds.length > 0
      ? "Belum tercatat (sesi belum selesai)"
      : summary.totalPlayTimeFormatted;

  // Header kompak (22mm)
  doc.setFillColor(...THEME);
  doc.rect(0, 0, W, 22, "F");
  doc.setTextColor(255);
  doc.setFont("helvetica", "bold").setFontSize(14.5);
  doc.text("LAPORAN TERAPI WICARA & PERNAPASAN", M, 10.5);
  doc.setFont("helvetica", "normal").setFontSize(9);
  doc.text("Wicara3D - Laporan Klinis Sesi Permainan Terakhir (Infinity Run)", M, 16.5);

  // Identitas & Metadata Sesi (2 kolom x 2 baris)
  const rightColX = W / 2 + 4;
  doc.setTextColor(30).setFontSize(9);
  doc.text(`Nama Pasien : ${patientName?.trim() || "-"}`, M, 29);
  doc.text(`Waktu Sesi : ${formatSessionTimestamp(summary.sessionId)}`, M, 34);
  doc.text(
    `Tanggal Cetak : ${new Date().toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}`,
    rightColX,
    29,
  );
  doc.text(`Status Akhir Sesi : ${formatEndReason(summary.endReason)}`, rightColX, 34);

  const compactTableStyles = { fontSize: 8.5, cellPadding: 1.8 };
  const compactHeadStyles = { fillColor: THEME, fontSize: 8.5, cellPadding: 2 };

  // Ringkasan Sesi (v1.2 Infinity Run)
  autoTable(doc, {
    startY: 39,
    head: [["Ringkasan Sesi", "Nilai"]],
    body: [
      ["Skor Akhir Sesi", `${summary.finalScore} PTS (Rekor Tertinggi: ${summary.highScore} PTS)`],
      ["Rintangan Dilewati", `${summary.obstaclesCleared} rintangan`],
      [
        "Tema Lingkungan & Intensitas",
        `${formatSeasonLabel(summary.season)} (Intensitas Lv ${summary.intensityLevel})`,
      ],
      ["Total Waktu Bermain Sesi", playTimeDisplay],
      ["Durasi Napas Maksimal", `${summary.maxBreathSeconds.toFixed(1)} detik`],
      [
        "Rata-rata Durasi Napas",
        `${summary.averageBreathSeconds.toFixed(1)} detik (${summary.breathSegmentsSeconds.length} segmen napas)`,
      ],
    ],
    theme: "grid",
    styles: compactTableStyles,
    headStyles: compactHeadStyles,
    columnStyles: { 0: { cellWidth: 72 } },
  });

  // Tabel Akurasi per Suku Kata (teruji dulu, lalu akurasi terendah = prioritas terapi)
  const hasAnyAttempt = summary.phonemeChartData.some((item) => item.attempts > 0);
  autoTable(doc, {
    startY: lastY() + 5,
    head: [["Suku Kata", "Percobaan", "Berhasil", "Akurasi", "Penilaian"]],
    body: hasAnyAttempt
      ? summary.phonemeChartData.map((r) => [
          r.label,
          r.attempts,
          r.success,
          r.attempts > 0 ? `${r.accuracy}%` : "-",
          r.status,
        ])
      : [[{ content: "Belum ada data pelafalan pada sesi ini.", colSpan: 5, styles: { halign: "center" } }]],
    theme: "grid",
    styles: compactTableStyles,
    headStyles: compactHeadStyles,
  });

  // Grafik: coba tangkap DOM via html2canvas; jika gagal (mis. warna oklch() Tailwind v4)
  // atau chartElement tidak dikirim, gambar 2 grafik native jsPDF (napas & akurasi suku kata).
  let chartEmbedded = false;
  if (chartElement) {
    try {
      const { default: html2canvas } = await import("html2canvas");
      const canvas = await html2canvas(chartElement, { scale: 2, backgroundColor: "#ffffff" });
      if (canvas.width > 0 && canvas.height > 0) {
        const w = W - 2 * M;
        const h = (canvas.height * w) / canvas.width;
        let y = lastY() + 6;
        if (y + h > H - 16) {
          doc.addPage();
          y = M;
        }
        doc.addImage(canvas.toDataURL("image/png"), "PNG", M, y, w, h);
        chartEmbedded = true;
      }
    } catch {
      // Fallback ke 2 grafik native jsPDF di bawah
    }
  }

  if (!chartEmbedded) {
    const breathEndY = drawNativeBreathChart(
      doc,
      summary.breathSegmentsSeconds,
      summary.averageBreathSeconds,
      {
        startY: lastY() + 6,
        margin: M,
        pageWidth: W,
        pageHeight: H,
      },
    );

    drawNativeAccuracyChart(doc, summary.phonemeChartData, {
      startY: breathEndY + 5,
      margin: M,
      pageWidth: W,
      pageHeight: H,
    });
  }

  // Footer semua halaman
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(8).setTextColor(120);
    doc.text(
      "Laporan dihasilkan otomatis oleh Wicara3D sebagai data pendukung, bukan diagnosis medis.",
      M,
      H - 10,
    );
    doc.text(`Halaman ${i}/${pages}`, W - M, H - 10, { align: "right" });
  }

  doc.save(`laporan-wicara3d-${formatLocalIsoDate()}.pdf`);
}
