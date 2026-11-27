// src/lib/pdf/report.ts
// Generator laporan klinis PDF (sisi client). Library dimuat dinamis -> bundle awal tetap kecil.

import type { jsPDF } from "jspdf";
import {
  formatDurationIndo,
  getStatisticsSummary,
  type PhonemeChartDatum,
} from "@/lib/storage/helpers";
import type { GameData } from "@/types/game";

export interface ReportOptions {
  patientName?: string;
  /** Elemen HTML grafik (mis. <div ref> pembungkus chart Recharts) untuk disematkan via html2canvas. */
  chartElement?: HTMLElement | null;
}

const pct = (success: number, attempts: number) =>
  attempts ? Math.round((success / attempts) * 100) : 0;

const assess = (p: number) => (p >= 80 ? "Baik" : p >= 50 ? "Cukup" : "Perlu latihan");

interface NativeChartLayout {
  startY: number;
  margin: number;
  pageWidth: number;
  pageHeight: number;
}

/**
 * Fallback grafik batang horizontal native menggunakan primitive jsPDF (`rect` + label teks).
 * Dipakai saat `chartElement` tidak diberikan atau `html2canvas` gagal mem-parsing warna `oklch()` Tailwind CSS v4.
 */
function drawNativeAccuracyChart(
  doc: jsPDF,
  items: PhonemeChartDatum[],
  { startY, margin, pageWidth, pageHeight }: NativeChartLayout,
): void {
  if (items.length === 0) return;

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

  // Header
  doc.setFillColor(...THEME);
  doc.rect(0, 0, W, 28, "F");
  doc.setTextColor(255);
  doc.setFont("helvetica", "bold").setFontSize(16);
  doc.text("LAPORAN TERAPI WICARA & PERNAPASAN", M, 13);
  doc.setFont("helvetica", "normal").setFontSize(10);
  doc.text("Wicara3D - Laporan Klinis Otomatis", M, 20);

  // Identitas
  doc.setTextColor(30).setFontSize(10);
  doc.text(`Nama Pasien   : ${patientName?.trim() || "-"}`, M, 38);
  doc.text(
    `Tanggal Cetak : ${new Date().toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}`,
    M,
    44,
  );

  // Ringkasan
  const { statistics: st, progress: pr } = data;
  const summary = getStatisticsSummary(data);
  const avgBreath = st.breath_sample_count ? st.breath_total_seconds / st.breath_sample_count : 0;

  autoTable(doc, {
    startY: 50,
    head: [["Ringkasan", "Nilai"]],
    body: [
      ["Total waktu bermain", formatDurationIndo(st.total_play_time_seconds)],
      ["Durasi napas terpanjang", `${st.max_breath_duration_seconds.toFixed(1)} detik`],
      ["Rata-rata durasi napas", `${avgBreath.toFixed(1)} detik`],
      ["Level tertinggi terbuka", `${pr.highest_level_reached} / 30`],
      ["Stage terbuka", `${pr.unlocked_stages.length} / 3`],
    ],
    theme: "grid",
    headStyles: { fillColor: THEME },
    columnStyles: { 0: { cellWidth: 70 } },
  });

  // Akurasi per suku kata (terendah dulu = prioritas terapi)
  const rows = Object.entries(st.phoneme_accuracy)
    .filter(([k, v]) => k.trim() !== "" && k.trim().toLowerCase() !== "lainnya" && v.attempts > 0)
    .map(([k, v]) => ({ k: k.toUpperCase(), ...v, p: pct(v.success, v.attempts) }))
    .sort((a, b) => a.p - b.p);

  autoTable(doc, {
    startY: lastY() + 8,
    head: [["Suku Kata", "Percobaan", "Berhasil", "Akurasi", "Penilaian"]],
    body: rows.length
      ? rows.map((r) => [r.k, r.attempts, r.success, `${r.p}%`, assess(r.p)])
      : [[{ content: "Belum ada data pelafalan.", colSpan: 5, styles: { halign: "center" } }]],
    theme: "grid",
    headStyles: { fillColor: THEME },
  });

  // Grafik: coba tangkap DOM via html2canvas; jika gagal (mis. warna oklch() Tailwind v4)
  // atau chartElement tidak diberikan, gambar grafik batang native jsPDF.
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
      // Fallback ke grafik batang native jsPDF di bawah
    }
  }

  if (!chartEmbedded) {
    drawNativeAccuracyChart(doc, summary.phonemeChartData, {
      startY: lastY() + 10,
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
