import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Calendar,
  Check,
  CloudRain,
  CloudSun,
  Crown,
  Droplets,
  Eye,
  MapPin,
  Moon,
  Music,
  Pause,
  Pencil,
  Play,
  QrCode,
  RefreshCw,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Sun,
  Ticket,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {
  ARENA_SECTIONS,
  ArenaSection,
  TIER_CONFIGS,
  TierId,
  getSectionAvailability,
  getSectionGateLabel,
} from '../arena/arenaData';
import { TimeOfDayMode, WeatherMode } from '../arena/buildArena';
import { MatchFixture, getMatchById, getMatchTicketPrice, parseBookingKey } from '../arena/matches';
import { BarcaCrest, SpotifyBadge } from './ClubLogos';

export type DrawerTab = 'tickets' | 'sections' | 'profile';

export type GlassTheme = 'liquid' | 'classic';

export type MembershipTier = 'Culé Guest' | 'Culé Premium' | 'Socio Member';

export interface UserProfile {
  name: string;
  email: string;
  memberId: string;
  favoriteStand: string;
  membershipTier: MembershipTier;
}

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
  timeOfDay: TimeOfDayMode;
  onChangeTimeOfDay: (mode: TimeOfDayMode) => void;
  glassTheme: GlassTheme;
  onChangeGlassTheme: (theme: GlassTheme) => void;
  weatherMode: WeatherMode;
  onChangeWeatherMode: (mode: WeatherMode) => void;
  autoWeatherCycle: boolean;
  onToggleAutoWeather: () => void;
  isAnthemPlaying: boolean;
  onToggleAnthem: () => void;
  roofOpen: boolean;
  onToggleRoof: () => void;
  sprinklersOn: boolean;
  onToggleSprinklers: () => void;
  mowersOn: boolean;
  onToggleMowers: () => void;
  userProfile: UserProfile;
  onUpdateUserProfile: (next: UserProfile) => void;
  pendingCartCount: number;
  pendingCartTotal: number;
  onOpenCartCheckout: () => void;
  onClearCart: () => void;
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
    <div className="ios-glass-tile overflow-hidden rounded-[24px] transition-all hover:border-[#ffd859]/55">
      {/* Translucent Blaugrana Pass Card Header */}
      <div
        className="flex items-center justify-between border-b border-white/14 px-4 py-2.5"
        style={{
          background:
            'linear-gradient(100deg, rgba(28,48,102,0.58) 0%, rgba(56,24,68,0.50) 48%, rgba(132,24,52,0.48) 100%)',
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
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/45 bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-bold tracking-[0.06em] text-emerald-200">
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
        <span className="absolute -left-2 h-4 w-4 rounded-full bg-black/45 shadow-inner" />
        <div className="w-full border-t border-dashed border-white/22" />
        <span className="absolute -right-2 h-4 w-4 rounded-full bg-black/45 shadow-inner" />
      </div>

      {/* Card Action Footer */}
      <div className="flex items-center justify-between gap-2 px-4 py-3">
        <div className="font-display text-xl font-extrabold tabular-nums text-[#ffe066]">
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
            className="ios-glass-pill flex h-8 w-8 items-center justify-center rounded-full text-white/85 hover:text-white"
          >
            <MapPin className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onReleaseTicket(item.bookingKey)}
            title="Release seat"
            className="ios-glass-pill flex h-8 w-8 items-center justify-center rounded-full text-white/85 hover:border-rose-400/60 hover:text-rose-200"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              onViewTicket(item.match.id, item.sectionId, item.seatId);
              onClose();
            }}
            className="ios-glass-cta-gold inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 font-display text-sm font-bold tracking-[0.06em]"
          >
            <Eye className="h-3.5 w-3.5" />
            VIEW TICKET
          </button>
        </div>
      </div>
    </div>
  );
};

const FAVORITE_STAND_OPTIONS = [
  'Tribuna (Main Stand)',
  'Lateral (East Stand)',
  'Gol Nord (North Goal)',
  'Gol Sud (South Goal)',
  'VIP Presidential Box',
];

const MEMBERSHIP_TIER_OPTIONS: MembershipTier[] = [
  'Culé Guest',
  'Culé Premium',
  'Socio Member',
];

const MowerGlyph: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M3 13h10.5l2.5 2H3v-2Z" />
    <path d="M6 13V9.5h4.5L13 13" />
    <path d="M6 9.5 4 5.5H2.5" />
    <circle cx="5.5" cy="15.5" r="2" />
    <circle cx="14.5" cy="15.5" r="2" />
  </svg>
);

const CanopyGlyph: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <ellipse cx="10" cy="10" rx="7.5" ry="4.5" />
    <ellipse cx="10" cy="10" rx="3.2" ry="1.8" />
    <path d="M2.5 10v2.5c0 2.4 3.4 4.2 7.5 4.2s7.5-1.8 7.5-4.2V10" />
  </svg>
);

export function getUserInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'FC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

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
  timeOfDay,
  onChangeTimeOfDay,
  glassTheme,
  onChangeGlassTheme,
  weatherMode,
  onChangeWeatherMode,
  autoWeatherCycle,
  onToggleAutoWeather,
  isAnthemPlaying,
  onToggleAnthem,
  roofOpen,
  onToggleRoof,
  sprinklersOn,
  onToggleSprinklers,
  mowersOn,
  onToggleMowers,
  userProfile,
  onUpdateUserProfile,
  pendingCartCount,
  pendingCartTotal,
  onOpenCartCheckout,
  onClearCart,
}) => {
  const [activeTab, setActiveTab] = useState<DrawerTab>(initialTab);
  const [tierFilter, setTierFilter] = useState<'all' | TierId>('all');
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [draftProfile, setDraftProfile] = useState<UserProfile>(userProfile);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setIsEditingProfile(false);
      setDraftProfile(userProfile);
    }
  }, [open, initialTab, userProfile]);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = draftProfile.name.trim() || 'Culé Supporter';
    const cleanedEmail = draftProfile.email.trim();
    onUpdateUserProfile({
      ...draftProfile,
      name: cleanedName,
      email: cleanedEmail,
    });
    setIsEditingProfile(false);
  };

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

  const currentMatchHeldSeatIds = useMemo(() => {
    const ids = new Set<string>();
    for (const key of bookedKeys) {
      const parsed = parseBookingKey(key);
      if (parsed.matchId === selectedMatch.id) {
        ids.add(parsed.seatId);
      }
    }
    return ids;
  }, [bookedKeys, selectedMatch.id]);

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
        className="ios-glass-scrim absolute inset-0 bg-black/45 transition-opacity"
      />

      {/* Floating iOS 26 Liquid Glass Side Sheet */}
      <aside className="ios-glass-sheet relative z-10 flex h-full w-full max-w-[430px] flex-col overflow-hidden rounded-[32px] text-white">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/14 px-5 py-4">
          <div className="flex items-center gap-3">
            <BarcaCrest className="h-9 w-9 shrink-0" />
            <div>
              <div className="flex items-center gap-1.5">
                <SpotifyBadge className="h-3.5 w-3.5" color="#f2c41a" waveColor="#0b1528" />
                <span className="text-[10px] font-semibold tracking-[0.14em] text-[#ffe066]">
                  SPOTIFY CAMP NOU
                </span>
              </div>
              <h2 className="font-display text-2xl font-bold leading-none tracking-wide text-white">
                {activeTab === 'tickets'
                  ? 'MY TICKET WALLET'
                  : activeTab === 'sections'
                  ? 'STADIUM SECTIONS'
                  : 'PROFILE & CONTROLS'}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="ios-glass-pill flex h-9 w-9 items-center justify-center rounded-full text-white/85 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 3-Tab iOS Segmented Control: Tickets · Sections · Profile & Controls */}
        <div className="border-b border-white/14 px-4 py-3">
          <div className="ios-glass-track grid grid-cols-3 gap-1 rounded-full p-1">
            <button
              type="button"
              onClick={() => setActiveTab('tickets')}
              className={`flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full py-2 text-xs font-semibold tracking-wide transition-all ${
                activeTab === 'tickets'
                  ? 'ios-glass-cta-gold'
                  : 'text-white/80 hover:bg-white/12 hover:text-white'
              }`}
            >
              <Ticket className="h-3.5 w-3.5 shrink-0" />
              <span>Tickets</span>
              {heldDetails.length > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums leading-none ${
                    activeTab === 'tickets'
                      ? 'bg-[#09111f]/18 text-[#09111f]'
                      : 'bg-[#f2b705]/28 text-[#ffe066]'
                  }`}
                >
                  {heldDetails.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('sections')}
              className={`flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full py-2 text-xs font-semibold tracking-wide transition-all ${
                activeTab === 'sections'
                  ? 'ios-glass-cta-gold'
                  : 'text-white/80 hover:bg-white/12 hover:text-white'
              }`}
            >
              <span>Sections</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums leading-none ${
                  activeTab === 'sections'
                    ? 'bg-[#09111f]/18 text-[#09111f]'
                    : 'bg-white/14 text-white/85'
                }`}
              >
                {ARENA_SECTIONS.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className={`flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full py-2 text-xs font-semibold tracking-wide transition-all ${
                activeTab === 'profile'
                  ? 'ios-glass-cta-gold'
                  : 'text-white/80 hover:bg-white/12 hover:text-white'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
              <span>Controls</span>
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
          className="flex items-center justify-between border-b border-white/14 bg-white/[0.06] px-4 py-2.5 text-left transition-colors hover:bg-white/[0.12]"
        >
          <div className="min-w-0">
            <div className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-[#ffe066]">
              {selectedMatch.competition} · {selectedMatch.shortDate} · {selectedMatch.time}
            </div>
            <div className="truncate text-xs font-semibold text-white">
              FC Barcelona v {selectedMatch.opponent}
            </div>
          </div>
          <span className="ios-glass-pill inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold text-white">
            <Calendar className="h-3 w-3 text-[#ffe066]" />
            Change
          </span>
        </button>

        {/* TAB 1: FEATURED MY TICKETS WALLET */}
        {activeTab === 'tickets' ? (
          <div className="arena-scroll flex-1 overflow-y-auto px-4 py-4">
            {pendingCartCount > 0 && (
              <div className="ios-glass-tile mb-4 flex items-center justify-between gap-3 rounded-[22px] border-sky-300/50 px-4 py-3">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-sky-200">
                    GROUP SEATS SELECTED
                  </div>
                  <div className="mt-0.5 text-xs font-semibold tabular-nums text-white">
                    {pendingCartCount} {pendingCartCount === 1 ? 'seat' : 'seats'} · ${pendingCartTotal}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onClearCart}
                    className="ios-glass-pill rounded-full px-2.5 py-1.5 text-[11px] font-medium text-white/85 hover:text-white"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenCartCheckout();
                    }}
                    className="ios-glass-cta-gold rounded-full px-3.5 py-1.5 font-display text-sm font-bold tracking-[0.06em]"
                  >
                    CHECKOUT
                  </button>
                </div>
              </div>
            )}

            {heldDetails.length > 0 ? (
              <div className="space-y-4">
                {/* Summary Strip */}
                <div className="ios-glass-tile flex items-center justify-between rounded-[22px] border-[#ffd859]/35 px-4 py-3">
                  <div>
                    <div className="text-[10px] font-semibold tracking-[0.1em] text-[#ffe066]">
                      ALL UPCOMING FIXTURES
                    </div>
                    <div className="mt-0.5 text-xs font-medium text-white/85">
                      {heldDetails.length} {heldDetails.length === 1 ? 'official pass' : 'official passes'} in wallet
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[9px] font-semibold tracking-[0.1em] text-white/65">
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
                <div className="ios-glass-tile flex h-20 w-20 items-center justify-center rounded-full">
                  <Ticket className="h-9 w-9 text-[#ffe066]" />
                </div>
                <h3 className="mt-5 font-display text-2xl font-bold tracking-wide text-white">
                  NO TICKETS YET
                </h3>
                <p className="mt-1.5 max-w-[260px] text-xs leading-relaxed text-white/75">
                  Choose any upcoming match date, pick an open seat inside Spotify Camp Nou, and your official ticket pass will appear here.
                </p>
                <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectSection('205');
                      onClose();
                    }}
                    className="ios-glass-cta-gold rounded-full px-5 py-2.5 font-display text-base font-bold tracking-[0.06em]"
                  >
                    EXPLORE SEC 205
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenMatchPicker();
                    }}
                    className="ios-glass-pill rounded-full px-5 py-2.5 text-xs font-semibold text-white"
                  >
                    Pick match date
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : activeTab === 'sections' ? (
          /* TAB 2: ALL STADIUM SECTIONS DIRECTORY */
          <>
            <div className="flex flex-wrap items-center gap-1.5 border-b border-white/14 px-4 py-3">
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
                      ? 'ios-glass-cta-gold'
                      : tab.id === 'vip'
                      ? 'ios-glass-pill-gold text-[#ffe484]'
                      : 'ios-glass-pill text-white/85 hover:text-white'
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
                const avail = getSectionAvailability(sec, currentMatchHeldSeatIds);
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => {
                      onSelectSection(sec.id);
                      onClose();
                    }}
                    className={`mb-1.5 flex w-full items-center justify-between rounded-[20px] px-3.5 py-2.5 text-left transition-all ${
                      isActive
                        ? 'ios-glass-tile border-[#ffd859]/70 bg-[#f2b705]/18'
                        : isVip
                        ? 'ios-glass-tile border-[#ffd859]/30 hover:border-[#ffd859]/60'
                        : 'border border-transparent hover:border-white/20 hover:bg-white/10'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-display text-xl font-bold tabular-nums tracking-wide ${
                            isVip ? 'text-[#ffe484]' : 'text-white'
                          }`}
                        >
                          {sec.id}
                        </span>
                        {isVip && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#ffd859]/50 bg-[#f2b705]/20 px-1.5 py-0.5 text-[9px] font-bold tracking-[0.08em] text-[#ffe484]">
                            <Crown className="h-2.5 w-2.5" />
                            VIP
                          </span>
                        )}
                        <span className="truncate text-xs text-white/85">
                          {sec.name} · {TIER_CONFIGS[sec.tier].label}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11px] tabular-nums text-white/65">
                        <span className={`h-2 w-2 shrink-0 rounded-full ${avail.dotClass}`} />
                        <span>{avail.remainingCount} seats open</span>
                        <span className="text-white/30">·</span>
                        <span className={avail.textClass}>{avail.label}</span>
                      </div>
                    </div>
                    <div className="shrink-0 pl-3 text-right">
                      <div className="font-display text-lg font-bold tabular-nums text-[#ffe066]">
                        ${price}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          /* TAB 3: USER PROFILE & STADIUM CONTROLS */
          <div className="arena-scroll flex-1 overflow-y-auto px-4 py-4">
            {/* Supporter Profile Card (Ready for future account sync) */}
            <section aria-label="Supporter profile">
              <div className="ios-glass-tile overflow-hidden rounded-[24px]">
                <div
                  className="flex items-center justify-between gap-3 border-b border-white/14 px-4 py-3.5"
                  style={{
                    background:
                      'linear-gradient(104deg, rgba(28,48,102,0.58) 0%, rgba(56,24,68,0.48) 50%, rgba(132,24,52,0.46) 100%)',
                  }}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-[#f2b705]/85 bg-black/40 font-display text-lg font-bold tracking-wider text-[#ffe066] shadow-md">
                      {getUserInitials(userProfile.name)}
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-white">
                        {userProfile.name}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] text-white/80">
                        <span className="font-semibold text-[#ffe484]">
                          {userProfile.membershipTier}
                        </span>
                        <span className="text-white/35">·</span>
                        <span className="tabular-nums">{userProfile.memberId}</span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftProfile(userProfile);
                      setIsEditingProfile((v) => !v);
                    }}
                    className="ios-glass-pill inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-semibold text-white hover:text-[#ffe066]"
                  >
                    <Pencil className="h-3 w-3" />
                    <span>{isEditingProfile ? 'Cancel' : 'Edit'}</span>
                  </button>
                </div>

                {isEditingProfile ? (
                  <form onSubmit={handleSaveProfile} className="space-y-3 px-4 py-3.5">
                    <div>
                      <label className="mb-1 block text-[10px] font-semibold uppercase tracking-[0.1em] text-white/70">
                        Supporter Name
                      </label>
                      <input
                        type="text"
                        value={draftProfile.name}
                        onChange={(e) =>
                          setDraftProfile((prev) => ({ ...prev, name: e.target.value }))
                        }
                        maxLength={40}
                        placeholder="Your name"
                        className="w-full rounded-xl border border-white/22 bg-black/32 px-3 py-2 text-xs text-white placeholder-white/45 focus:border-[#ffd859]/80 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] font-semibold uppercase tracking-[0.1em] text-white/70">
                        Email (for future tickets &amp; sync)
                      </label>
                      <input
                        type="email"
                        value={draftProfile.email}
                        onChange={(e) =>
                          setDraftProfile((prev) => ({ ...prev, email: e.target.value }))
                        }
                        maxLength={60}
                        placeholder="cule@fcbarcelona.cat"
                        className="w-full rounded-xl border border-white/22 bg-black/32 px-3 py-2 text-xs text-white placeholder-white/45 focus:border-[#ffd859]/80 focus:outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="mb-1 block text-[10px] font-semibold uppercase tracking-[0.1em] text-white/70">
                          Membership
                        </label>
                        <select
                          value={draftProfile.membershipTier}
                          onChange={(e) =>
                            setDraftProfile((prev) => ({
                              ...prev,
                              membershipTier: e.target.value as MembershipTier,
                            }))
                          }
                          className="w-full rounded-xl border border-white/22 bg-[#12161f] px-2.5 py-2 text-xs text-white focus:border-[#ffd859]/80 focus:outline-none"
                        >
                          {MEMBERSHIP_TIER_OPTIONS.map((tier) => (
                            <option key={tier} value={tier}>
                              {tier}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] font-semibold uppercase tracking-[0.1em] text-white/70">
                          Preferred Stand
                        </label>
                        <select
                          value={draftProfile.favoriteStand}
                          onChange={(e) =>
                            setDraftProfile((prev) => ({
                              ...prev,
                              favoriteStand: e.target.value,
                            }))
                          }
                          className="w-full rounded-xl border border-white/22 bg-[#12161f] px-2.5 py-2 text-xs text-white focus:border-[#ffd859]/80 focus:outline-none"
                        >
                          {FAVORITE_STAND_OPTIONS.map((stand) => (
                            <option key={stand} value={stand}>
                              {stand}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setIsEditingProfile(false)}
                        className="ios-glass-pill rounded-full px-3.5 py-1.5 text-xs font-medium text-white/85 hover:text-white"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="ios-glass-cta-gold inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold"
                      >
                        <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                        Save Details
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="divide-y divide-white/12 px-4 py-1">
                    <div className="flex items-center justify-between py-2.5 text-xs">
                      <span className="flex items-center gap-2 text-white/70">
                        <User className="h-3.5 w-3.5 text-[#ffe066]" />
                        Account Email
                      </span>
                      <span className="max-w-[200px] truncate font-medium text-white">
                        {userProfile.email || 'Not linked yet'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-2.5 text-xs">
                      <span className="flex items-center gap-2 text-white/70">
                        <MapPin className="h-3.5 w-3.5 text-[#ffe066]" />
                        Preferred Stand
                      </span>
                      <span className="max-w-[200px] truncate font-medium text-white">
                        {userProfile.favoriteStand}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-2.5 text-xs">
                      <span className="flex items-center gap-2 text-white/70">
                        <Ticket className="h-3.5 w-3.5 text-[#ffe066]" />
                        Saved Passes
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveTab('tickets')}
                        className="font-semibold tabular-nums text-[#ffe066] hover:underline"
                      >
                        {heldDetails.length}{' '}
                        {heldDetails.length === 1 ? 'ticket' : 'tickets'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* Atmosphere & Audio Controls */}
            <section className="mt-5 border-t border-white/14 pt-4" aria-label="Atmosphere and audio">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-white/65">
                  Theme, Atmosphere &amp; Audio
                </h3>
              </div>

              <div className="space-y-2.5">
                {/* Glassmorphism UI Theme Switcher (iOS Liquid Glass / Classic Navy Glass) */}
                <div className="ios-glass-tile flex items-center justify-between gap-3 rounded-[22px] px-3.5 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                        glassTheme === 'liquid'
                          ? 'border-white/35 bg-white/18 text-white'
                          : 'border-[#f2b705]/45 bg-[#122244] text-[#ffe066]'
                      }`}
                    >
                      <Sparkles className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white">Glass Theme</div>
                      <div className="text-[11px] text-white/68">
                        {glassTheme === 'liquid' ? 'Liquid Glass' : 'Classic Glass'}
                      </div>
                    </div>
                  </div>

                  <div className="ios-glass-track flex shrink-0 rounded-full p-0.5">
                    <button
                      type="button"
                      onClick={() => onChangeGlassTheme('liquid')}
                      aria-pressed={glassTheme === 'liquid'}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-all ${
                        glassTheme === 'liquid'
                          ? 'ios-glass-cta-gold'
                          : 'text-white/75 hover:text-white'
                      }`}
                    >
                      Liquid
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeGlassTheme('classic')}
                      aria-pressed={glassTheme === 'classic'}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-all ${
                        glassTheme === 'classic'
                          ? 'ios-glass-cta-blue'
                          : 'text-white/75 hover:text-white'
                      }`}
                    >
                      Classic
                    </button>
                  </div>
                </div>

                {/* Day / Night Mode Segmented Switch */}
                <div className="ios-glass-tile flex items-center justify-between gap-3 rounded-[22px] px-3.5 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/12 text-[#ffe066]">
                      {timeOfDay === 'day' ? (
                        <Sun className="h-4 w-4 text-[#ffe066]" />
                      ) : (
                        <Moon className="h-4 w-4 text-sky-200" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white">Match Lighting</div>
                      <div className="text-[11px] text-white/68">
                        {timeOfDay === 'night' ? 'Floodlit night match' : 'Clear Barcelona daylight'}
                      </div>
                    </div>
                  </div>

                  <div className="ios-glass-track flex shrink-0 rounded-full p-0.5">
                    <button
                      type="button"
                      onClick={() => onChangeTimeOfDay('night')}
                      aria-pressed={timeOfDay === 'night'}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-all ${
                        timeOfDay === 'night'
                          ? 'ios-glass-cta-blue'
                          : 'text-white/75 hover:text-white'
                      }`}
                    >
                      <Moon className="h-3 w-3" />
                      Night
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeTimeOfDay('day')}
                      aria-pressed={timeOfDay === 'day'}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-all ${
                        timeOfDay === 'day'
                          ? 'ios-glass-cta-gold'
                          : 'text-white/75 hover:text-white'
                      }`}
                    >
                      <Sun className="h-3 w-3" />
                      Day
                    </button>
                  </div>
                </div>

                {/* Stadium Weather Segmented Switch (Clear / Light Rain / Light Snow) */}
                <div className="ios-glass-tile rounded-[22px] px-3.5 py-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                          weatherMode === 'rain'
                            ? 'border-sky-300/55 bg-sky-500/22 text-sky-200'
                            : weatherMode === 'snow'
                            ? 'border-cyan-200/60 bg-cyan-400/22 text-cyan-100'
                            : 'border-white/20 bg-white/12 text-[#ffe066]'
                        }`}
                      >
                        {weatherMode === 'rain' ? (
                          <CloudRain className="h-4 w-4" />
                        ) : weatherMode === 'snow' ? (
                          <Snowflake className="h-4 w-4" />
                        ) : (
                          <CloudSun className="h-4 w-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white">Stadium Weather</div>
                        <div className="text-[11px] text-white/68">
                          {weatherMode === 'rain'
                            ? 'Light drizzle'
                            : weatherMode === 'snow'
                            ? 'Gentle snowfall'
                            : 'Clear sky'}
                          {autoWeatherCycle ? ' · Auto 25s' : ''}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={onToggleAutoWeather}
                      aria-pressed={autoWeatherCycle}
                      title="Automatically cycle Clear, Rain, and Snow every 25 seconds"
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-semibold transition-all ${
                        autoWeatherCycle
                          ? 'ios-glass-pill-gold text-[#ffe484]'
                          : 'ios-glass-pill text-white/75 hover:text-white'
                      }`}
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Auto</span>
                    </button>
                  </div>

                  <div className="ios-glass-track mt-2.5 grid grid-cols-3 gap-1 rounded-full p-0.5">
                    <button
                      type="button"
                      onClick={() => onChangeWeatherMode('clear')}
                      aria-pressed={weatherMode === 'clear'}
                      className={`inline-flex items-center justify-center gap-1 rounded-full py-1.5 text-[11px] font-semibold transition-all ${
                        weatherMode === 'clear'
                          ? 'ios-glass-cta-gold'
                          : 'text-white/75 hover:text-white'
                      }`}
                    >
                      <CloudSun className="h-3 w-3" />
                      Clear
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeWeatherMode('rain')}
                      aria-pressed={weatherMode === 'rain'}
                      className={`inline-flex items-center justify-center gap-1 rounded-full py-1.5 text-[11px] font-semibold transition-all ${
                        weatherMode === 'rain'
                          ? 'ios-glass-cta-blue'
                          : 'text-white/75 hover:text-white'
                      }`}
                    >
                      <CloudRain className="h-3 w-3" />
                      Rain
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeWeatherMode('snow')}
                      aria-pressed={weatherMode === 'snow'}
                      className={`inline-flex items-center justify-center gap-1 rounded-full py-1.5 text-[11px] font-semibold transition-all ${
                        weatherMode === 'snow'
                          ? 'border border-cyan-100/75 bg-gradient-to-b from-cyan-200 to-cyan-400 text-[#09111f] shadow-sm'
                          : 'text-white/75 hover:text-white'
                      }`}
                    >
                      <Snowflake className="h-3 w-3" />
                      Snow
                    </button>
                  </div>
                </div>

                {/* Cant del Barça Stadium Anthem */}
                <div className="ios-glass-tile flex items-center justify-between gap-3 rounded-[22px] px-3.5 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                        isAnthemPlaying
                          ? 'border-[#ffd859]/60 bg-[#f2b705]/22 text-[#ffe066]'
                          : 'border-white/20 bg-white/12 text-white/80'
                      }`}
                    >
                      <Music className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white">Cant del Barça</div>
                      <div className="text-[11px] text-white/68">
                        {isAnthemPlaying ? 'Stadium anthem playing' : 'Anthem paused'}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    data-anthem-toggle="true"
                    onClick={onToggleAnthem}
                    aria-pressed={isAnthemPlaying}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
                      isAnthemPlaying
                        ? 'ios-glass-cta-gold'
                        : 'ios-glass-pill text-white hover:text-[#ffe066]'
                    }`}
                  >
                    {isAnthemPlaying ? (
                      <>
                        <Pause className="h-3.5 w-3.5 fill-current" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5 fill-current" />
                        <span>Play</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Retractable Canopy Roof */}
                <div className="ios-glass-tile flex items-center justify-between gap-3 rounded-[22px] px-3.5 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                        roofOpen
                          ? 'border-amber-300/55 bg-amber-400/20 text-amber-200'
                          : 'border-white/20 bg-white/12 text-white/80'
                      }`}
                    >
                      <CanopyGlyph className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white">Arena Canopy Roof</div>
                      <div className="text-[11px] text-white/68">
                        {roofOpen ? 'Roof open · bowl visible' : 'Roof closed · exterior view'}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={roofOpen}
                    onClick={onToggleRoof}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
                      roofOpen
                        ? 'border-[#ffe484]/70 bg-[#f2b705]'
                        : 'border-white/20 bg-white/18'
                    }`}
                  >
                    <span
                      className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-md transition-transform ${
                        roofOpen ? 'translate-x-5.5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>
              </div>
            </section>

            {/* Pitch Groundskeeping Controls */}
            <section className="mt-5 border-t border-white/14 pt-4" aria-label="Pitch groundskeeping">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-white/65">
                  Pitch Groundskeeping
                </h3>
              </div>

              <div className="space-y-2.5">
                {/* Pitch Sprinklers Toggle */}
                <div className="ios-glass-tile flex items-center justify-between gap-3 rounded-[22px] px-3.5 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                        sprinklersOn
                          ? 'border-sky-300/60 bg-sky-500/22 text-sky-200'
                          : 'border-white/20 bg-white/12 text-white/80'
                      }`}
                    >
                      <Droplets className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white">Pitch Sprinklers</div>
                      <div className="text-[11px] text-white/68">
                        {sprinklersOn ? 'Pop-up irrigation active' : 'Irrigation off'}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={sprinklersOn}
                    onClick={onToggleSprinklers}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
                      sprinklersOn
                        ? 'border-sky-200/70 bg-sky-500'
                        : 'border-white/20 bg-white/18'
                    }`}
                  >
                    <span
                      className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-md transition-transform ${
                        sprinklersOn ? 'translate-x-5.5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>

                {/* Turf Mowers Toggle */}
                <div className="ios-glass-tile flex items-center justify-between gap-3 rounded-[22px] px-3.5 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                        mowersOn
                          ? 'border-emerald-300/60 bg-emerald-500/22 text-emerald-200'
                          : 'border-white/20 bg-white/12 text-white/80'
                      }`}
                    >
                      <MowerGlyph className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white">Turf Mowers</div>
                      <div className="text-[11px] text-white/68">
                        {mowersOn ? 'Cutting stripes on pitch' : 'Parked at touchline'}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={mowersOn}
                    onClick={onToggleMowers}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
                      mowersOn
                        ? 'border-emerald-200/70 bg-emerald-500'
                        : 'border-white/20 bg-white/18'
                    }`}
                  >
                    <span
                      className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-md transition-transform ${
                        mowersOn ? 'translate-x-5.5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>
              </div>
            </section>
          </div>
        )}

        <div className="border-t border-white/14 px-5 py-3 text-[11px] text-white/68">
          {activeTab === 'tickets'
            ? 'Tap any pass QR to open live hand-held ticket view.'
            : activeTab === 'sections'
            ? 'Select any section to fly inside Spotify Camp Nou.'
            : 'Stadium settings apply live · Supporter profile ready for future account sync.'}
        </div>
      </aside>
    </div>
  );
};
