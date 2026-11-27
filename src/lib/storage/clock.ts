// src/lib/storage/clock.ts
// Waktu tepercaya untuk cooldown.
// - Online : memakai header `Date` dari server (kebal terhadap jam PC yang diubah).
// - Offline: memakai performance.now() (monotonic, kebal terhadap perubahan jam selama sesi).

let anchor: { wall: number; perf: number } | null = null;

/** Waktu "terpercaya" sekarang (epoch ms). */
export function trustedNow(): number {
  anchor ??= { wall: Date.now(), perf: performance.now() };
  return anchor.wall + (performance.now() - anchor.perf);
}

/** Sinkronisasi dengan server. Panggil saat app dibuka & saat tab kembali aktif. */
export async function syncClock(): Promise<boolean> {
  const p0 = performance.now();
  try {
    const res = await fetch("/", { method: "HEAD", cache: "no-store" });
    const server = Date.parse(res.headers.get("date") ?? "");
    if (Number.isNaN(server)) throw new Error("no date header");
    const rtt = performance.now() - p0;
    anchor = { wall: server + rtt / 2, perf: performance.now() };
    return true;
  } catch {
    // Offline: hanya boleh MAJU. Jam perangkat yang dimundurkan diabaikan.
    const wall = Date.now();
    if (wall > trustedNow()) anchor = { wall, perf: performance.now() };
    return false;
  }
}
