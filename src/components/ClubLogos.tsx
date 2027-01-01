import React from 'react';

export const BARCA_CREST_SRC = '/assets/aistudio/image_91764afd.png';

/** Official FC Barcelona transparent PNG crest logo. */
export const BarcaCrest: React.FC<{ className?: string }> = ({ className = 'h-7 w-7' }) => (
  <img
    src={BARCA_CREST_SRC}
    alt="FC Barcelona crest"
    draggable={false}
    className={`select-none object-contain ${className}`}
  />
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
