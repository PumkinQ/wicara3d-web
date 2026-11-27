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
  const headerHeight = 14;
  const plotHeight = 38;
  const footerHeight = 9;
  const totalHeight = segments.length > 0 ? headerHeight + plotHeight + footerHeight : 24;

  let y = startY;
  if (y + totalHeight > pageHeight - 20) {
    doc.addPage();
    y = margin;
  }

  // Judul grafik
  doc.setFont("helvetica", "bold").setFontSize(11).setTextColor(30);
  doc.text("Grafik Durasi Kestabilan Napas per Segmen", margin, y + 4);

  const startIdx = Math.max(0, segments.length - MAX_BARS);
  const visible = segments.slice(startIdx);

  doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(110);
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
    doc.rect(margin, y + 12, pageWidth - 2 * margin, 10, "FD");
    doc.setFont("helvetica", "italic").setFontSize(8.5).setTextColor(100);
    doc.text(
      "Belum ada segmen napas yang tercatat pada sesi permainan ini.",
      pageWidth / 2,
      y + 18.2,
      { align: "center" },
    );
    return y + 24;
  }

  const yAxisW = 14;
  const plotX = margin + yAxisW;
  const plotY = y + headerHeight;
  const plotW = Math.max(60, pageWidth - 2 * margin - yAxisW);
  const maxVal = Math.max(1, ...visible, averageSeconds);
  const yMax = Math.ceil(maxVal * 1.15);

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

    // Label durasi di atas batang
    doc.setFont("helvetica", "normal").setFontSize(6.5).setTextColor(30);
    doc.text(`${sec.toFixed(1)}`, bx + barW / 2, Math.max(plotY - 1, by - 1.2), {
      align: "center",
    });

    // Label nomor segmen di bawah sumbu X
    doc.setFont("helvetica", "normal").setFontSize(6.5).setTextColor(100);
    doc.text(`#${startIdx + idx + 1}`, bx + barW / 2, plotY + plotHeight + 4, {
      align: "center",
    });
  });

  // Garis referensi rata-rata durasi napas
  if (averageSeconds > 0 && averageSeconds <= yMax) {
    const avgY = plotY + plotHeight - (averageSeconds / yMax) * plotHeight;
    doc.setDrawColor(217, 119, 6);
    doc.line(plotX, avgY, plotX + plotW, avgY);
    doc.setFont("helvetica", "bold").setFontSize(7).setTextColor(180, 83, 9);
    doc.text(
      `Rata-rata: ${averageSeconds.toFixed(1)} dtk`,
      plotX + plotW,
      Math.max(plotY + 3, avgY - 1.2),
      { align: "right" },
    );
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

  const rowHeight = 9;
  const barHeight = 5;
  const headerHeight = 14;
  const axisHeight = 7;
  const totalHeight = headerHeight + items.length * rowHeight + axisHeight;

  let y = startY;
  if (y + totalHeight > pageHeight - 20) {
    doc.addPage();
    y = margin;
  }

  // Judul grafik
  doc.setFont("helvetica", "bold").setFontSize(11).setTextColor(30);
  doc.text("Grafik Akurasi Pelafalan per Suku Kata", margin, y + 4);
  doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(110);
  doc.text("Urutan dari akurasi terendah (prioritas latihan) ke tertinggi", margin, y + 9);

  const labelColW = 16;
  const valueColW = 34;
  const barX = margin + labelColW + 2;
  const barMaxW = Math.max(40, pageWidth - 2 * margin - labelColW - valueColW - 4);

  let rowY = y + headerHeight;

  for (const item of items) {
    // Label suku kata
    doc.setFont("helvetica", "bold").setFontSize(9).setTextColor(30);
    doc.text(item.label, margin, rowY + 3.8);

    // Track bar (100%)
    doc.setFillColor(229, 231, 235);
    doc.rect(barX, rowY, barMaxW, barHeight, "F");

    // Filled bar sesuai persentase akurasi
    if (item.accuracy > 0) {
      const fillColor: [number, number, number] =
        item.accuracy >= 80
          ? [15, 118, 110]
          : item.accuracy >= 50
            ? [217, 119, 6]
            : [220, 38, 38];
      doc.setFillColor(...fillColor);
      doc.rect(barX, rowY, (barMaxW * item.accuracy) / 100, barHeight, "F");
    }

    // Nilai akurasi & jumlah percobaan
    doc.setFont("helvetica", "normal").setFontSize(8.5).setTextColor(55);
    doc.text(
      `${item.accuracy}% (${item.success}/${item.attempts})`,
      pageWidth - margin,
      rowY + 3.8,
      { align: "right" },
    );

    rowY += rowHeight;
  }

  // Skala horizontal 0% - 50% - 100%
  doc.setDrawColor(203, 213, 225);
  doc.line(barX, rowY, barX + barMaxW, rowY);
  doc.setFont("helvetica", "normal").setFontSize(7.5).setTextColor(120);
  doc.text("0%", barX, rowY + 4);
  doc.text("50%", barX + barMaxW / 2, rowY + 4, { align: "center" });
  doc.text("100%", barX + barMaxW, rowY + 4, { align: "right" });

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

  // Header
  doc.setFillColor(...THEME);
  doc.rect(0, 0, W, 28, "F");
  doc.setTextColor(255);
  doc.setFont("helvetica", "bold").setFontSize(16);
  doc.text("LAPORAN TERAPI WICARA & PERNAPASAN", M, 13);
  doc.setFont("helvetica", "normal").setFontSize(10);
  doc.text("Wicara3D - Laporan Klinis Sesi Permainan Terakhir (Infinity Run)", M, 20);

  // Identitas & Metadata Sesi
  doc.setTextColor(30).setFontSize(9.5);
  doc.text(`Nama Pasien       : ${patientName?.trim() || "-"}`, M, 36);
  doc.text(
    `Tanggal Cetak     : ${new Date().toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}`,
    M,
    41.5,
  );
  doc.text(`Waktu Sesi        : ${formatSessionTimestamp(summary.sessionId)}`, M, 47);
  doc.text(`Status Akhir Sesi : ${formatEndReason(summary.endReason)}`, M, 52.5);

  // Ringkasan Sesi (v1.2 Infinity Run)
  autoTable(doc, {
    startY: 58,
    head: [["Ringkasan Sesi", "Nilai"]],
    body: [
      ["Skor Akhir Sesi", `${summary.finalScore} PTS (Rekor Tertinggi: ${summary.highScore} PTS)`],
      ["Rintangan Dilewati", `${summary.obstaclesCleared} rintangan`],
      [
        "Tema Lingkungan & Intensitas",
        `${formatSeasonLabel(summary.season)} (Intensitas Lv ${summary.intensityLevel})`,
      ],
      ["Total Waktu Bermain Sesi", summary.totalPlayTimeFormatted],
      ["Durasi Napas Maksimal", `${summary.maxBreathSeconds.toFixed(1)} detik`],
      [
        "Rata-rata Durasi Napas",
        `${summary.averageBreathSeconds.toFixed(1)} detik (${summary.breathSegmentsSeconds.length} segmen napas)`,
      ],
    ],
    theme: "grid",
    headStyles: { fillColor: THEME },
    columnStyles: { 0: { cellWidth: 72 } },
  });

  // Tabel Akurasi per Suku Kata (terendah dulu = prioritas terapi)
  const hasAnyAttempt = summary.phonemeChartData.some((item) => item.attempts > 0);
  autoTable(doc, {
    startY: lastY() + 8,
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
    headStyles: { fillColor: THEME },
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
        let y = lastY() + 8;
        if (y + h > H - 20) {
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
        startY: lastY() + 10,
        margin: M,
        pageWidth: W,
        pageHeight: H,
      },
    );

    drawNativeAccuracyChart(doc, summary.phonemeChartData, {
      startY: breathEndY + 8,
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

  doc.save(`laporan-wicara3d-${new Date().toISOString().slice(0, 10)}.pdf`);
}
