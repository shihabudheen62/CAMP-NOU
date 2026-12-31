import React from 'react';

/** Crisp FC Barcelona crest shield SVG. */
export const BarcaCrest: React.FC<{ className?: string }> = ({ className = 'h-7 w-7' }) => (
  <svg viewBox="0 0 40 42" className={className} aria-label="FC Barcelona crest">
    <path
      d="M5 4.5 L12.5 2.5 L20 5.5 L27.5 2.5 L35 4.5 C36.2 8 36 12 34.6 15.2 C37.2 19.5 36.2 28 31.8 33.4 C27.8 38.2 22.8 40 20 41 C17.2 40 12.2 38.2 8.2 33.4 C3.8 28 2.8 19.5 5.4 15.2 C4 12 3.8 8 5 4.5Z"
      fill="#0b1020"
      stroke="#f2c41a"
      strokeWidth="1.6"
    />
    <clipPath id="barcaCrestClip">
      <path d="M7.2 6.5 L12.8 5 L20 7.6 L27.2 5 L32.8 6.5 C33.8 9.2 33.4 12.4 32.1 15.2 C34.5 19.2 33.5 26.8 29.8 31.6 C26.6 35.6 22.4 37.3 20 38.1 C17.6 37.3 13.4 35.6 10.2 31.6 C6.5 26.8 5.5 19.2 7.9 15.2 C6.6 12.4 6.2 9.2 7.2 6.5Z" />
    </clipPath>
    <g clipPath="url(#barcaCrestClip)">
      {/* St. George cross */}
      <rect x="4" y="4" width="16" height="14" fill="#ffffff" />
      <rect x="10.2" y="4" width="3.4" height="14" fill="#c8102e" />
      <rect x="4" y="9.5" width="16" height="3.2" fill="#c8102e" />
      {/* Catalan Senyera */}
      <rect x="20" y="4" width="16" height="14" fill="#f5c41a" />
      <rect x="22" y="4" width="2.2" height="14" fill="#c8102e" />
      <rect x="26.2" y="4" width="2.2" height="14" fill="#c8102e" />
      <rect x="30.4" y="4" width="2.2" height="14" fill="#c8102e" />
      {/* Blaugrana stripes */}
      <rect x="4" y="22.5" width="32" height="17" fill="#004d98" />
      <rect x="9.5" y="22.5" width="4.2" height="17" fill="#a50044" />
      <rect x="17.9" y="22.5" width="4.2" height="17" fill="#a50044" />
      <rect x="26.3" y="22.5" width="4.2" height="17" fill="#a50044" />
      {/* Center gold band */}
      <rect x="4" y="17.5" width="32" height="5.2" fill="#f5c41a" />
      {/* Classic football */}
      <circle cx="20" cy="30.2" r="4.8" fill="#f5c41a" stroke="#182236" strokeWidth="1" />
      <path
        d="M16.2 28.4 Q20 30.2 23.8 28.4 M16.4 32.1 Q20 30.2 23.6 32.1 M20 25.4 L20 35"
        stroke="#182236"
        strokeWidth="0.7"
        fill="none"
      />
    </g>
    <text
      x="20"
      y="21.4"
      textAnchor="middle"
      fontSize="4.6"
      fontWeight="800"
      fill="#0d1324"
      fontFamily="DM Sans, sans-serif"
      letterSpacing="0.5"
    >
      FCB
    </text>
  </svg>
);

/** Crisp Spotify acoustic sound-wave circular emblem. */
export const SpotifyBadge: React.FC<{ className?: string; color?: string; waveColor?: string }> = ({
  className = 'h-5 w-5',
  color = '#1ed760',
  waveColor = '#09111f',
}) => (
  <svg viewBox="0 0 24 24" className={className} aria-label="Spotify emblem">
    <circle cx="12" cy="12" r="11" fill={color} />
    <path
      d="M6.4 8.9 C10.3 7.8 14.5 8.1 17.8 9.9"
      fill="none"
      stroke={waveColor}
      strokeWidth="2.1"
      strokeLinecap="round"
    />
    <path
      d="M7.3 12.6 C10.5 11.7 14 12 16.8 13.6"
      fill="none"
      stroke={waveColor}
      strokeWidth="1.75"
      strokeLinecap="round"
    />
    <path
      d="M8.1 16.1 C10.8 15.4 13.6 15.7 15.9 17.0"
      fill="none"
      stroke={waveColor}
      strokeWidth="1.45"
      strokeLinecap="round"
    />
  </svg>
);

/** Official-style Spotify Camp Nou + FC Barcelona header lockup. */
export const CampNouLockup: React.FC = () => (
  <span className="inline-flex items-center gap-2 sm:gap-3">
    <BarcaCrest className="h-6 w-6 shrink-0 drop-shadow-[0_2px_8px_rgba(0,0,0,0.45)] sm:h-8 sm:w-8" />
    <span className="h-4 w-px bg-white/20 sm:h-5" aria-hidden="true" />
    <span className="inline-flex items-center gap-1.5 sm:gap-2">
      <SpotifyBadge className="h-4 w-4 shrink-0 sm:h-[22px] sm:w-[22px]" color="#f2c41a" waveColor="#0c1528" />
      <span className="flex flex-col items-start leading-none">
        <span className="text-[8px] font-semibold tracking-[0.16em] text-[#f2c41a] sm:text-[10px]">
          SPOTIFY
        </span>
        <span className="whitespace-nowrap font-display text-[17px] font-bold tracking-[0.07em] text-[#f8fafc] sm:text-[26px]">
          CAMP NOU
        </span>
      </span>
    </span>
  </span>
);
