"use client";

import React from "react";

interface GameBackdropProps {
  variant?: "scenic" | "canvas";
}

/**
 * Latar belakang dunia Wicara3D bergaya ilustrasi pedesaan 2D hangat:
 * - "scenic": langit biru pastel (#CBEBFA), awan putih, bukit hijau berlapis (#A3D95B & #7EC845),
 *   jalan setapak pasir krem (#E8C988), serta siluet pagar kayu (#B86B28) & pepohonan di tepi.
 * - "canvas": kanvas krem hangat terang (#FAF6EE) dengan garis aksen kayu (#D9C5A0).
 */
export function GameBackdrop({ variant = "canvas" }: GameBackdropProps) {
  if (variant === "canvas") {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 bg-[#FAF6EE]"
      >
        <div className="absolute inset-x-0 top-0 h-2 bg-[#B86B28]/80" />
        <div className="absolute inset-x-0 top-2 h-1 bg-[#D9C5A0]" />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#CBEBFA]"
    >
      {/* Awan putih lembut */}
      <svg
        viewBox="0 0 1440 320"
        preserveAspectRatio="none"
        className="absolute top-0 left-0 w-full h-[38%]"
      >
        <g fill="#FFFFFF" opacity="0.85">
          <ellipse cx="190" cy="95" rx="75" ry="26" />
          <ellipse cx="235" cy="84" rx="48" ry="24" />
          <ellipse cx="155" cy="98" rx="40" ry="18" />

          <ellipse cx="1120" cy="78" rx="90" ry="28" />
          <ellipse cx="1175" cy="66" rx="54" ry="24" />
          <ellipse cx="1070" cy="82" rx="46" ry="20" />

          <ellipse cx="680" cy="58" rx="64" ry="20" />
          <ellipse cx="715" cy="50" rx="38" ry="17" />
        </g>
      </svg>

      {/* Lanskap pedesaan berlapis: bukit, jalan setapak, pepohonan & pagar kayu di tepi */}
      <svg
        viewBox="0 0 1440 460"
        preserveAspectRatio="none"
        className="absolute bottom-0 left-0 w-full h-[54%] min-h-[260px]"
      >
        {/* Bukit jauh (#A3D95B) */}
        <path
          d="M0,210 Q320,100 700,195 T1440,175 L1440,460 L0,460 Z"
          fill="#A3D95B"
        />

        {/* Bukit dekat (#7EC845) */}
        <path
          d="M0,275 Q380,195 760,260 T1440,245 L1440,460 L0,460 Z"
          fill="#7EC845"
        />

        {/* Jalan setapak pasir krem mengarah ke tengah (#E8C988) */}
        <path
          d="M610,460 Q675,335 712,248 L742,248 Q785,335 865,460 Z"
          fill="#E8C988"
        />
        <path
          d="M625,460 Q682,340 715,252"
          fill="none"
          stroke="#D9B46A"
          strokeWidth="4"
          opacity="0.7"
        />

        {/* Siluet pepohonan di tepi kiri */}
        <g transform="translate(36, 175)">
          <rect x="24" y="68" width="14" height="48" rx="4" fill="#B86B28" />
          <circle cx="31" cy="52" r="34" fill="#5FA832" />
          <circle cx="14" cy="64" r="22" fill="#7EC845" />
        </g>
        <g transform="translate(116, 205) scale(0.8)">
          <rect x="24" y="68" width="14" height="44" rx="4" fill="#9A561E" />
          <circle cx="31" cy="52" r="32" fill="#4D9126" />
        </g>

        {/* Siluet pepohonan di tepi kanan */}
        <g transform="translate(1320, 165)">
          <rect x="24" y="68" width="14" height="52" rx="4" fill="#B86B28" />
          <circle cx="31" cy="50" r="36" fill="#5FA832" />
          <circle cx="48" cy="62" r="22" fill="#7EC845" />
        </g>
        <g transform="translate(1245, 200) scale(0.78)">
          <rect x="24" y="68" width="14" height="44" rx="4" fill="#9A561E" />
          <circle cx="31" cy="52" r="32" fill="#4D9126" />
        </g>

        {/* Siluet pagar kayu di tepi kiri & kanan bawah (#B86B28) */}
        <g fill="#B86B28">
          <rect x="0" y="395" width="215" height="10" rx="3" />
          <rect x="0" y="422" width="215" height="10" rx="3" />
          <rect x="24" y="380" width="14" height="80" rx="4" />
          <rect x="88" y="380" width="14" height="80" rx="4" />
          <rect x="152" y="380" width="14" height="80" rx="4" />

          <rect x="1225" y="395" width="215" height="10" rx="3" />
          <rect x="1225" y="422" width="215" height="10" rx="3" />
          <rect x="1274" y="380" width="14" height="80" rx="4" />
          <rect x="1338" y="380" width="14" height="80" rx="4" />
          <rect x="1402" y="380" width="14" height="80" rx="4" />
        </g>
      </svg>
    </div>
  );
}
