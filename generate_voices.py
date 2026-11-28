import asyncio
import os
import edge_tts

VOICE = "id-ID-GadisNeural"  # Alternatif suara laki-laki: "id-ID-ArdiNeural"
OUTPUT_DIR = os.path.join("public", "sounds")
PAUSE_MS = 700               # Jeda hening (ms) sebelum mengucapkan suku kata target
REPEAT_TARGET = False        # Ubah ke True jika ingin suku kata diulang 2x

os.makedirs(OUTPUT_DIR, exist_ok=True)

# 1 frame hening standar MPEG-2 Layer III (24kHz, 48kbps, mono) = tepat 24 ms
SILENT_MP3_FRAME = b"\xff\xf3\x64\xc4" + (b"\x00" * 140)


def make_silence(ms: int) -> bytes:
    return SILENT_MP3_FRAME * max(1, round(ms / 24))


async def synth_mp3(text: str, rate: str) -> bytes:
    tts = edge_tts.Communicate(text, VOICE, rate=rate)
    audio = bytearray()
    async for chunk in tts.stream():
        if chunk["type"] == "audio":
            audio.extend(chunk["data"])
    return bytes(audio)


# Format: (penjelasan singkat cara melafalkan, suku kata target tanpa tanda titik)
SCRIPTS = {
    "voice_pa.mp3": (
        "Rapatkan kedua bibir, lalu buka dengan cepat. Coba ucapkan",
        "paa",
    ),
    "voice_ma.mp3": (
        "Rapatkan kedua bibir dengan lembut. Coba ucapkan",
        "maa",
    ),
    "voice_ti.mp3": (
        "Tempelkan ujung lidah di belakang gigi atas, lalu tersenyum. Coba ucapkan",
        "tii",
    ),
    "voice_bu.mp3": (
        "Rapatkan bibir, lalu bulatkan ke depan. Coba ucapkan",
        "buu",
    ),
}


async def main():
    pause_before_target = make_silence(PAUSE_MS)
    pause_repeat = make_silence(450)

    for filename, (intro_text, target_syllable) in SCRIPTS.items():
        intro_audio = await synth_mp3(intro_text, rate="-8%")
        target_audio = await synth_mp3(target_syllable, rate="-25%")

        combined = intro_audio + pause_before_target + target_audio
        if REPEAT_TARGET:
            combined += pause_repeat + target_audio

        out_path = os.path.join(OUTPUT_DIR, filename)
        with open(out_path, "wb") as f:
            f.write(combined)
        print(f"Berhasil dibuat: {out_path}")


if __name__ == "__main__":
    asyncio.run(main())