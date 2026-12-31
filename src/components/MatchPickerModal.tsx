import React, { useEffect } from 'react';
import { Calendar, Check, Clock, Ticket, X } from 'lucide-react';
import { MatchFixture, UPCOMING_MATCHES } from '../arena/matches';
import { BarcaCrest, SpotifyBadge } from './ClubLogos';

interface MatchPickerModalProps {
  open: boolean;
  selectedMatchId: string;
  ticketCountByMatch: Record<string, number>;
  onSelectMatch: (matchId: string) => void;
  onClose: () => void;
}

const TAG_CLASSES: Record<MatchFixture['tagTone'], string> = {
  gold: 'border-[#f2b705]/45 bg-[#f2b705]/18 text-[#f2b705]',
  blue: 'border-sky-400/45 bg-sky-500/18 text-sky-300',
  garnet: 'border-rose-400/45 bg-rose-500/18 text-rose-200',
  emerald: 'border-emerald-400/45 bg-emerald-500/18 text-emerald-300',
};

export const MatchPickerModal: React.FC<MatchPickerModalProps> = ({
  open,
  selectedMatchId,
  ticketCountByMatch,
  onSelectMatch,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Select upcoming match"
    >
      <button
        type="button"
        aria-label="Close match picker"
        onClick={onClose}
        className="absolute inset-0 bg-[#050912]/58 backdrop-blur-md transition-opacity"
      />

      <div
        className="relative z-10 flex max-h-[88vh] w-full max-w-[540px] flex-col overflow-hidden rounded-[28px] border border-white/22 bg-[#0b1528]/82 text-[#f4f6fa] shadow-[0_32px_90px_rgba(0,0,0,0.72)] backdrop-blur-2xl"
        style={{
          animation: 'modalPop 0.28s cubic-bezier(0.22, 1, 0.36, 1) both',
        }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between border-b border-white/14 px-5 py-4"
          style={{
            background:
              'linear-gradient(96deg, rgba(22,34,68,0.85) 0%, rgba(42,24,52,0.8) 45%, rgba(102,19,40,0.72) 100%)',
          }}
        >
          <div className="flex items-center gap-3">
            <BarcaCrest className="h-9 w-9 shrink-0" />
            <div>
              <div className="flex items-center gap-1.5">
                <SpotifyBadge className="h-3.5 w-3.5" color="#f2c41a" waveColor="#1b2243" />
                <span className="text-[10px] font-semibold tracking-[0.14em] text-[#f2b705]">
                  SPOTIFY CAMP NOU
                </span>
              </div>
              <h2 className="font-display text-2xl font-bold leading-none tracking-wide text-white">
                UPCOMING MATCHES
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/18 bg-white/10 text-[#d5e0f0] transition-colors hover:bg-white/20 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Match Fixtures */}
        <div className="arena-scroll flex-1 space-y-2.5 overflow-y-auto px-4 py-4">
          {UPCOMING_MATCHES.map((m) => {
            const isSelected = m.id === selectedMatchId;
            const heldCount = ticketCountByMatch[m.id] ?? 0;

            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  onSelectMatch(m.id);
                  onClose();
                }}
                className={`group flex w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 text-left transition-all ${
                  isSelected
                    ? 'border-[#f2b705]/70 bg-[#f2b705]/14 shadow-[0_8px_28px_rgba(242,183,5,0.16)]'
                    : 'border-white/12 bg-white/[0.04] hover:border-white/28 hover:bg-white/[0.09]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[9.5px] font-bold tracking-[0.06em] ${TAG_CLASSES[m.tagTone]}`}
                    >
                      {m.tag}
                    </span>
                    <span className="text-[10.5px] font-medium text-[#9cb1cf]">
                      {m.competition}
                    </span>
                    {heldCount > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[9.5px] font-bold text-emerald-300">
                        <Ticket className="h-2.5 w-2.5" />
                        {heldCount} booked
                      </span>
                    )}
                  </div>

                  <div className="mt-1.5 truncate font-display text-xl font-extrabold leading-tight tracking-[0.02em] text-white sm:text-2xl">
                    FC Barcelona <span className="font-normal text-[#8fa4c4]">v</span> {m.opponent}
                  </div>

                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] tabular-nums text-[#b6c7e0]">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3 w-3 text-[#f2b705]/85" />
                      {m.dateLabel}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3 text-[#f2b705]/85" />
                      {m.time}
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  <div className="text-right leading-none">
                    <div className="text-[9px] font-semibold tracking-[0.08em] text-[#8fa4c4]">
                      FROM
                    </div>
                    <div className="font-display text-xl font-bold tabular-nums text-[#f2b705]">
                      ${Math.round((85 * m.priceMultiplier) / 5) * 5}
                    </div>
                  </div>
                  {isSelected ? (
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#f2b705] text-[#09111f]">
                      <Check className="h-3.5 w-3.5 stroke-[3]" />
                    </span>
                  ) : (
                    <span className="rounded-full border border-white/16 bg-white/8 px-2.5 py-0.5 text-[10px] font-semibold text-[#d2deef] transition-colors group-hover:bg-white/18 group-hover:text-white">
                      Select
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        <div className="border-t border-white/12 px-5 py-3 text-[11px] text-[#9fb2cd]">
          Pick any match date above to preview seats and book official Spotify Camp Nou passes.
        </div>
      </div>
    </div>
  );
};
