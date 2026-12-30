import React from "react";
export default function Travel() {
  return (
    <svg viewBox="0 0 520 420" aria-hidden="true" className="scene" fill="none">
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="#cfe8df" />
          <stop offset="1" stopColor="#f6f4db" />
        </linearGradient>
        <linearGradient id="book" x1="0" y1="1" x2="1" y2="0">
          <stop stopColor="#023f3b" />
          <stop offset="1" stopColor="#128073" />
        </linearGradient>
        <filter id="shadow" x="-50%" y="-50%" width="200%" height="200%">
          <feDropShadow
            dx="3"
            dy="13"
            stdDeviation="12"
            floodColor="#233929"
            floodOpacity=".22"
          />
        </filter>
        <pattern id="grain" width="4" height="4" patternUnits="userSpaceOnUse">
          <path
            d="M0 0L4 4M0 4L4 0"
            stroke="white"
            opacity=".06"
            strokeWidth=".6"
          />
        </pattern>
        <clipPath id="bg">
          <rect x="38" y="37" width="442" height="336" rx="165" />
        </clipPath>
      </defs>
      <g clipPath="url(#bg)">
        <path fill="url(#sky)" d="M30 20h460v360H30z" />
        <circle cx="394" cy="172" r="64" fill="#ffc678" />
        <g fill="#fcfbf5">
          <path d="M302 130h131q-9-13-31-13a28 28 0 00-51 0q-17-7-28 8z" />
          <path d="M40 161h133q-6-14-35-14a24 24 0 00-43-1q-23-6-32 9z" />
        </g>
        <path
          fill="#afcec2"
          d="M0 310v-76h49v-31h11v17h6v-27h11v48h14v-62h17v62h31v-37h250v27h15v-39h24v39h8v-21h15v-42h11v41h10v-42h11v34h24v101z"
        />
        <path fill="#8eb6a8" d="M0 245l124-17 329 16 51-7v84H0z" />
        <path
          d="M64 278l403-11m-382 38l403-16"
          stroke="#faf6da"
          strokeDasharray="31 14"
          strokeWidth="4"
        />
      </g>
      <path
        d="M26 205C4 144 55 57 145 52S244 113 211 104C169 92 219 26 349 54"
        stroke="#31796d"
        strokeDasharray="6 6"
        strokeWidth="2.2"
      />
      <g transform="translate(320 57) rotate(-15) scale(.92)" fill="#14554f">
        <path d="M0 0l-13-24h10L17-6h31L12-53h16L86-7h48q27 7 2 15H86L28 50H12L48 8H17L-3 24h-10z" />
        <path d="M22-49L78-6H59zM19 46L78 8H58Z" fill="#2d8074" />
      </g>
      <g filter="url(#shadow)">
        <g transform="translate(241 60) rotate(16)">
          <rect width="178" height="291" rx="15" fill="#fffcf3" />
          <path fill="#f17a53" d="M0 15Q0 0 15 0H163Q178 0 178 15V45H0Z" />
          <path stroke="white" strokeWidth="4" d="M20 23h58m42 0h38" />
          <path
            d="M17 70h48m39 0h55M17 126h48m39 0h42M17 158h136"
            stroke="#bfd2c8"
            strokeWidth="6"
          />
          <path
            d="M17 92h37m51 0h52M17 142h34m55 0h34"
            stroke="#204946"
            strokeWidth="10"
          />
          <path stroke="#b3bcb7" strokeDasharray="5 4" d="M4 187h170" />
          <path
            d="M16 235h144"
            strokeWidth="45"
            stroke="#234642"
            strokeDasharray="2 2 4 3 1 3 1 1 2 1 3 4 5 2 1 2"
          />
        </g>
        <g transform="translate(79 134) rotate(-12)">
          <rect y="7" width="190" height="251" rx="15" fill="#043631" />
          <rect x="7" y="8" width="185" height="243" rx="14" fill="#f1e2bd" />
          <rect width="194" height="246" rx="14" fill="url(#book)" />
          <rect width="194" height="246" rx="14" fill="url(#grain)" />
          <path stroke="#002f2e" opacity=".55" strokeWidth="3" d="M12 4v238" />
          <rect
            x="21"
            y="12"
            width="161"
            height="220"
            rx="9"
            stroke="#dbbd72"
            opacity=".6"
          />
          <g stroke="#f1d493" strokeWidth="2.5" transform="translate(102 113)">
            <circle r="47" />
            <ellipse rx="23" ry="47" />
            <path d="M0-47v94M-47 0h94M-41-23Q0-9 41-23M-41 23Q0 9 41 23" />
            <path d="M-29-73H29m-67 146h76m-65 9h54" strokeWidth="4" />
            <rect
              x="-12"
              y="95"
              width="24"
              height="13"
              rx="2"
              strokeWidth="1.5"
            />
            <circle cy="101.5" r="3" strokeWidth="1.5" />
          </g>
        </g>
      </g>
      <g transform="translate(346 297) rotate(10)" filter="url(#shadow)">
        <circle r="55" fill="#fffef4" />
        <circle r="46" fill="#167562" />
        <circle r="39" stroke="#91c9ae" strokeDasharray="2 4" />
        <path
          d="M-21-1l15 15 27-30"
          stroke="white"
          strokeWidth="9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}
