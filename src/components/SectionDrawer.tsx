import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Calendar, Check, Crown, Eye, MapPin, QrCode, Ticket, Trash2, X } from 'lucide-react';
import { ARENA_SECTIONS, ArenaSection, TIER_CONFIGS, TierId, getSectionGateLabel } from '../arena/arenaData';
import { MatchFixture, getMatchById, getMatchTicketPrice, parseBookingKey } from '../arena/matches';
import { BarcaCrest, SpotifyBadge } from './ClubLogos';

export type DrawerTab = 'tickets' | 'sections';

interface SectionDrawerProps {
  open: boolean;
  initialTab: DrawerTab;
  selectedMatch: MatchFixture;
  onClose: () => void;
  onOpenMatchPicker: () => void;
  activeSectionId: string | null;
  bookedKeys: Set<string>;
  onSelectSection: (sectionId: string) => void;
  onJumpToSeat: (matchId: string, sectionId: string, seatId: string) => void;
  onViewTicket: (matchId: string, sectionId: string, seatId: string) => void;
  onReleaseTicket: (bookingKey: string) => void;
}

interface HeldTicketItem {
  bookingKey: string;
  match: MatchFixture;
  seatId: string;
  sectionId: string;
  zoneLabel: string;
  tierLabel: string;
  row: number;
  seat: number;
  gate: string;
  price: number;
  ref: string;
}

const MiniTicketCard: React.FC<{
  item: HeldTicketItem;
  onViewTicket: (matchId: string, sectionId: string, seatId: string) => void;
  onJumpToSeat: (matchId: string, sectionId: string, seatId: string) => void;
  onReleaseTicket: (bookingKey: string) => void;
  onClose: () => void;
}> = ({ item, onViewTicket, onJumpToSeat, onReleaseTicket, onClose }) => {
  const [qrUrl, setQrUrl] = useState('');

  useEffect(() => {
    const payload = [
      'SPOTIFY CAMP NOU — OFFICIAL MATCH PASS',
      `FC Barcelona v ${item.match.opponent} · ${item.match.competition}`,
      `${item.match.dateLabel}, ${item.match.time}`,
      `Section ${item.sectionId} (${item.zoneLabel}, ${item.tierLabel})`,
      `Row ${item.row} · Seat ${item.seat} · Gate ${item.gate}`,
      `Ref: ${item.ref}`,
      `Total: $${item.price}`,
    ].join('\n');

    let cancelled = false;
    QRCode.toDataURL(payload, {
      width: 160,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#09111f', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setQrUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrUrl('');
      });

    return () => {
      cancelled = true;
    };
  }, [item]);

  return (
    <div className="overflow-hidden rounded-[22px] border border-white/18 bg-[#0e1a30]/78 shadow-[0_14px_38px_rgba(0,0,0,0.45)] backdrop-blur-xl transition-transform hover:border-[#f2b705]/45">
      {/* Blaugrana Pass Card Header */}
      <div
        className="flex items-center justify-between px-4 py-2.5"
        style={{
          background:
            'linear-gradient(98deg, #172347 0%, #2b1836 42%, #681329 82%, #851631 100%)',
        }}
      >
        <div className="flex items-center gap-2">
          <BarcaCrest className="h-6 w-6 shrink-0" />
          <div className="leading-none">
            <div className="flex items-center gap-1.5">
              <SpotifyBadge className="h-3 w-3 shrink-0" color="#f2c41a" waveColor="#2b1836" />
              <span className="font-display text-xs font-bold uppercase tracking-[0.08em] text-white">
                {item.match.competition}
              </span>
            </div>
            <div className="mt-0.5 text-[9px] font-medium tabular-nums tracking-[0.06em] text-white/80">
              {item.match.shortDate} · {item.match.time} · {item.ref}
            </div>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/18 px-2.5 py-0.5 text-[10px] font-bold tracking-[0.06em] text-emerald-300">
          <Check className="h-2.5 w-2.5 stroke-[3]" />
          VALID
        </span>
      </div>

      {/* Main Pass Body: Match info + Seat grid + Scannable QR thumbnail */}
      <div className="flex items-center justify-between gap-3 px-4 py-3.5">
        <div className="min-w-0 flex-1">
          <div className="truncate font-display text-lg font-extrabold uppercase leading-tight tracking-[0.02em] text-white">
            BARÇA v {item.match.opponent}
          </div>
          <div className="mt-0.5 truncate text-[10.5px] text-[#a7bad6]">
            {item.zoneLabel} · {item.tierLabel}
          </div>

          <div className="mt-2.5 grid grid-cols-4 gap-2 border-t border-white/10 pt-2">
            <div>
              <div className="text-[8.5px] font-semibold tracking-[0.08em] text-[#7f96b8]">
                SEC
              </div>
              <div className="font-display text-base font-bold leading-none tabular-nums text-white">
                {item.sectionId}
              </div>
            </div>
            <div>
              <div className="text-[8.5px] font-semibold tracking-[0.08em] text-[#7f96b8]">
                ROW
              </div>
              <div className="font-display text-base font-bold leading-none tabular-nums text-white">
                {item.row}
              </div>
            </div>
            <div>
              <div className="text-[8.5px] font-semibold tracking-[0.08em] text-[#7f96b8]">
                SEAT
              </div>
              <div className="font-display text-base font-bold leading-none tabular-nums text-white">
                {item.seat}
              </div>
            </div>
            <div>
              <div className="text-[8.5px] font-semibold tracking-[0.08em] text-[#7f96b8]">
                GATE
              </div>
              <div className="font-display text-base font-bold leading-none tabular-nums text-[#f2b705]">
                {item.gate}
              </div>
            </div>
          </div>
        </div>

        {/* Crisp QR Code Thumb */}
        <button
          type="button"
          onClick={() => {
            onViewTicket(item.match.id, item.sectionId, item.seatId);
            onClose();
          }}
          aria-label={`Open ticket ${item.ref}`}
          className="shrink-0 overflow-hidden rounded-xl border border-white/20 bg-white p-1.5 shadow-md transition-transform hover:scale-105"
        >
          {qrUrl ? (
            <img
              src={qrUrl}
              alt={`QR ${item.ref}`}
              className="h-[62px] w-[62px] object-contain"
            />
          ) : (
            <div className="flex h-[62px] w-[62px] items-center justify-center">
              <QrCode className="h-7 w-7 text-slate-400" />
            </div>
          )}
        </button>
      </div>

      {/* Perforated Boarding-Pass Divider with Side Notches */}
      <div className="relative flex items-center px-3">
        <span className="absolute -left-2 h-4 w-4 rounded-full bg-[#091120] shadow-inner" />
        <div className="w-full border-t border-dashed border-white/18" />
        <span className="absolute -right-2 h-4 w-4 rounded-full bg-[#091120] shadow-inner" />
      </div>

      {/* Card Action Footer */}
      <div className="flex items-center justify-between gap-2 px-4 py-3">
        <div className="font-display text-xl font-extrabold tabular-nums text-[#f2b705]">
          ${item.price}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              onJumpToSeat(item.match.id, item.sectionId, item.seatId);
              onClose();
            }}
            title="Go to seat"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/16 bg-white/8 text-[#c9d6e8] transition-colors hover:bg-white/18 hover:text-white"
          >
            <MapPin className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onReleaseTicket(item.bookingKey)}
            title="Release seat"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/16 bg-white/8 text-[#c9d6e8] transition-colors hover:border-rose-400/50 hover:bg-rose-500/20 hover:text-rose-200"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              onViewTicket(item.match.id, item.sectionId, item.seatId);
              onClose();
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#f2b705] px-4 py-1.5 font-display text-sm font-bold tracking-[0.06em] text-[#09111f] shadow-md transition-colors hover:bg-[#ffca2c]"
          >
            <Eye className="h-3.5 w-3.5" />
            VIEW TICKET
          </button>
        </div>
      </div>
    </div>
  );
};

export const SectionDrawer: React.FC<SectionDrawerProps> = ({
  open,
  initialTab,
  selectedMatch,
  onClose,
  onOpenMatchPicker,
  activeSectionId,
  bookedKeys,
  onSelectSection,
  onJumpToSeat,
  onViewTicket,
  onReleaseTicket,
}) => {
  const [activeTab, setActiveTab] = useState<DrawerTab>(initialTab);
  const [tierFilter, setTierFilter] = useState<'all' | TierId>('all');

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
    }
  }, [open, initialTab]);

  const heldDetails = useMemo<HeldTicketItem[]>(() => {
    const items: HeldTicketItem[] = [];
    for (const key of bookedKeys) {
      const { matchId, seatId } = parseBookingKey(key);
      const [secId, rowStr, seatStr] = seatId.split('-');
      const sec = ARENA_SECTIONS.find((s) => s.id === secId);
      if (!sec) continue;
      const match = getMatchById(matchId);
      const row = Number(rowStr);
      const seat = Number(seatStr);
      items.push({
        bookingKey: key,
        match,
        seatId,
        sectionId: sec.id,
        zoneLabel: sec.name,
        tierLabel: TIER_CONFIGS[sec.tier].label,
        row,
        seat,
        gate: getSectionGateLabel(sec.id),
        price: getMatchTicketPrice(sec.price, match),
        ref: `${match.code}-${sec.id}-${String(row).padStart(2, '0')}${String(seat).padStart(2, '0')}`,
      });
    }
    return items;
  }, [bookedKeys]);

  const filteredSections: ArenaSection[] = useMemo(() => {
    const list =
      tierFilter === 'all'
        ? ARENA_SECTIONS
        : ARENA_SECTIONS.filter((s) => s.tier === tierFilter);
    return [...list].sort((a, b) => {
      const aVip = a.tier === 'vip';
      const bVip = b.tier === 'vip';
      if (aVip && !bVip) return -1;
      if (!aVip && bVip) return 1;
      if (aVip && bVip) return a.id.localeCompare(b.id, undefined, { numeric: true });
      return Number(a.id) - Number(b.id);
    });
  }, [tierFilter]);

  const totalHeldPrice = heldDetails.reduce((acc, s) => acc + s.price, 0);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 flex p-3 sm:p-4">
      <button
        type="button"
        aria-label="Close drawer"
        onClick={onClose}
        className="absolute inset-0 bg-[#050911]/50 backdrop-blur-sm transition-opacity"
      />

      {/* Floating Rounded Glassmorphism Wallet & Directory Panel */}
      <aside className="relative z-10 flex h-full w-full max-w-[430px] flex-col overflow-hidden rounded-[28px] border border-white/22 bg-[#0a1324]/82 text-[#f4f6fa] shadow-[0_28px_80px_rgba(0,0,0,0.72)] backdrop-blur-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/12 px-5 py-4">
          <div className="flex items-center gap-3">
            <BarcaCrest className="h-9 w-9 shrink-0" />
            <div>
              <div className="flex items-center gap-1.5">
                <SpotifyBadge className="h-3.5 w-3.5" color="#f2c41a" waveColor="#0b1528" />
                <span className="text-[10px] font-semibold tracking-[0.14em] text-[#f2b705]">
                  SPOTIFY CAMP NOU
                </span>
              </div>
              <h2 className="font-display text-2xl font-bold leading-none tracking-wide text-[#f4f6fa]">
                {activeTab === 'tickets' ? 'MY TICKET WALLET' : 'STADIUM SECTIONS'}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/16 bg-white/8 text-[#c9d6e8] transition-colors hover:bg-white/18 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Prominent Segmented Tabs giving MY TICKETS top-level spotlight */}
        <div className="border-b border-white/12 px-4 py-3">
          <div className="grid grid-cols-2 gap-1.5 rounded-full border border-white/14 bg-white/[0.06] p-1">
            <button
              type="button"
              onClick={() => setActiveTab('tickets')}
              className={`flex items-center justify-center gap-2 rounded-full py-2 text-xs font-semibold tracking-wide transition-all ${
                activeTab === 'tickets'
                  ? 'bg-[#f2b705] text-[#09111f] shadow-md'
                  : 'text-[#c9d6e8] hover:bg-white/10 hover:text-white'
              }`}
            >
              <Ticket className="h-3.5 w-3.5" />
              <span>My Tickets</span>
              {heldDetails.length > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums leading-none ${
                    activeTab === 'tickets'
                      ? 'bg-[#09111f]/18 text-[#09111f]'
                      : 'bg-[#f2b705]/25 text-[#f2b705]'
                  }`}
                >
                  {heldDetails.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('sections')}
              className={`flex items-center justify-center gap-2 rounded-full py-2 text-xs font-semibold tracking-wide transition-all ${
                activeTab === 'sections'
                  ? 'bg-[#f2b705] text-[#09111f] shadow-md'
                  : 'text-[#c9d6e8] hover:bg-white/10 hover:text-white'
              }`}
            >
              <span>All Sections</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums leading-none ${
                  activeTab === 'sections'
                    ? 'bg-[#09111f]/18 text-[#09111f]'
                    : 'bg-white/12 text-[#c9d6e8]'
                }`}
              >
                {ARENA_SECTIONS.length}
              </span>
            </button>
          </div>
        </div>

        {/* Active Match Switcher Strip */}
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenMatchPicker();
          }}
          className="flex items-center justify-between border-b border-white/12 bg-white/[0.04] px-4 py-2.5 text-left transition-colors hover:bg-white/[0.08]"
        >
          <div className="min-w-0">
            <div className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-[#f2b705]">
              {selectedMatch.competition} · {selectedMatch.shortDate} · {selectedMatch.time}
            </div>
            <div className="truncate text-xs font-semibold text-white">
              FC Barcelona v {selectedMatch.opponent}
            </div>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/18 bg-white/10 px-2.5 py-1 text-[10px] font-semibold text-[#dce6f5]">
            <Calendar className="h-3 w-3 text-[#f2b705]" />
            Change
          </span>
        </button>

        {/* TAB 1: FEATURED MY TICKETS WALLET */}
        {activeTab === 'tickets' ? (
          <div className="arena-scroll flex-1 overflow-y-auto px-4 py-4">
            {heldDetails.length > 0 ? (
              <div className="space-y-4">
                {/* Summary Strip */}
                <div className="flex items-center justify-between rounded-2xl border border-[#f2b705]/30 bg-gradient-to-r from-[#f2b705]/12 via-white/[0.04] to-[#8a1530]/18 px-4 py-3">
                  <div>
                    <div className="text-[10px] font-semibold tracking-[0.1em] text-[#f2b705]">
                      ALL UPCOMING FIXTURES
                    </div>
                    <div className="mt-0.5 text-xs font-medium text-[#dce6f5]">
                      {heldDetails.length} {heldDetails.length === 1 ? 'official pass' : 'official passes'} in wallet
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[9px] font-semibold tracking-[0.1em] text-[#9fb2cc]">
                      TOTAL
                    </div>
                    <div className="font-display text-2xl font-extrabold leading-none tabular-nums text-white">
                      ${totalHeldPrice}
                    </div>
                  </div>
                </div>

                {/* Boarding-Pass Ticket Cards */}
                <div className="space-y-3.5">
                  {heldDetails.map((item) => (
                    <MiniTicketCard
                      key={item.bookingKey}
                      item={item}
                      onViewTicket={onViewTicket}
                      onJumpToSeat={onJumpToSeat}
                      onReleaseTicket={onReleaseTicket}
                      onClose={onClose}
                    />
                  ))}
                </div>
              </div>
            ) : (
              /* Empty Wallet State */
              <div className="flex h-full flex-col items-center justify-center px-6 py-12 text-center">
                <div className="flex h-20 w-20 items-center justify-center rounded-full border border-white/16 bg-white/[0.06] shadow-inner">
                  <Ticket className="h-9 w-9 text-[#f2b705]/85" />
                </div>
                <h3 className="mt-5 font-display text-2xl font-bold tracking-wide text-white">
                  NO TICKETS YET
                </h3>
                <p className="mt-1.5 max-w-[260px] text-xs leading-relaxed text-[#9cb0cc]">
                  Choose any upcoming match date, pick an open seat inside Spotify Camp Nou, and your official ticket pass will appear here.
                </p>
                <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectSection('205');
                      onClose();
                    }}
                    className="rounded-full bg-[#f2b705] px-5 py-2.5 font-display text-base font-bold tracking-[0.06em] text-[#09111f] shadow-lg transition-colors hover:bg-[#ffca2c]"
                  >
                    EXPLORE SEC 205
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenMatchPicker();
                    }}
                    className="rounded-full border border-white/18 bg-white/8 px-5 py-2.5 text-xs font-semibold text-[#d7e2f2] transition-colors hover:bg-white/16 hover:text-white"
                  >
                    Pick match date
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* TAB 2: ALL STADIUM SECTIONS DIRECTORY */
          <>
            <div className="flex flex-wrap items-center gap-1.5 border-b border-white/12 px-4 py-3">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'vip', label: 'VIP Box' },
                  { id: 'lower', label: '1st Tier' },
                  { id: 'club', label: '2nd Tier' },
                  { id: 'upper', label: '3rd Tier' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTierFilter(tab.id)}
                  className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium transition-all ${
                    tierFilter === tab.id
                      ? 'bg-[#f2b705] text-[#09111f] shadow-md'
                      : tab.id === 'vip'
                      ? 'border border-[#f2b705]/45 bg-[#f2b705]/12 text-[#f6cf59] hover:bg-[#f2b705]/24'
                      : 'border border-white/14 bg-white/8 text-[#c9d6e8] hover:bg-white/16 hover:text-white'
                  }`}
                >
                  {tab.id === 'vip' && <Crown className="h-3 w-3" />}
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="arena-scroll flex-1 overflow-y-auto px-3 py-2.5">
              {filteredSections.map((sec) => {
                const isActive = sec.id === activeSectionId;
                const isVip = sec.tier === 'vip';
                const price = getMatchTicketPrice(sec.price, selectedMatch);
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => {
                      onSelectSection(sec.id);
                      onClose();
                    }}
                    className={`mb-1.5 flex w-full items-center justify-between rounded-2xl px-3.5 py-2.5 text-left transition-all ${
                      isActive
                        ? 'border border-[#f2b705]/65 bg-[#f2b705]/16 shadow-sm'
                        : isVip
                        ? 'border border-[#f2b705]/28 bg-[#f2b705]/[0.06] hover:border-[#f2b705]/55 hover:bg-[#f2b705]/12'
                        : 'border border-transparent hover:border-white/12 hover:bg-white/8'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-display text-xl font-bold tabular-nums tracking-wide ${
                            isVip ? 'text-[#f6cf59]' : 'text-[#f4f6fa]'
                          }`}
                        >
                          {sec.id}
                        </span>
                        {isVip && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#f2b705]/45 bg-[#f2b705]/16 px-1.5 py-0.5 text-[9px] font-bold tracking-[0.08em] text-[#f7cf54]">
                            <Crown className="h-2.5 w-2.5" />
                            VIP
                          </span>
                        )}
                        <span className="truncate text-xs text-[#c2d1e5]">
                          {sec.name} · {TIER_CONFIGS[sec.tier].label}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] tabular-nums text-[#8ea3c2]">
                        {sec.availableCount} seats open
                      </div>
                    </div>
                    <div className="shrink-0 pl-3 text-right">
                      <div className="font-display text-lg font-bold tabular-nums text-[#f2b705]">
                        ${price}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        )}

        <div className="border-t border-white/12 px-5 py-3 text-[11px] text-[#9bb0cc]">
          Tap any pass QR to open live hand-held ticket view.
        </div>
      </aside>
    </div>
  );
};
