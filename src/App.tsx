import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Check,
  ChevronDown,
  Crown,
  Eye,
  Menu,
  ShoppingBag,
  SlidersHorizontal,
  Ticket,
  User,
  Users,
  X,
} from 'lucide-react';
import {
  ARENA_SECTIONS,
  TIER_CONFIGS,
  ViewMode,
  getSectionAvailability,
  getSectionById,
} from './arena/arenaData';
import { ArenaViewport, HoverAnchor } from './arena/ArenaViewport';
import { TimeOfDayMode, WeatherMode } from './arena/buildArena';
import {
  DEFAULT_MATCH_ID,
  getMatchById,
  getMatchTicketPrice,
  makeBookingKey,
  parseBookingKey,
} from './arena/matches';
import {
  DrawerTab,
  GlassTheme,
  SectionDrawer,
  UserProfile,
  getUserInitials,
} from './components/SectionDrawer';
import { TicketModal, TicketSeatItem } from './components/TicketModal';
import { MatchPickerModal } from './components/MatchPickerModal';
import { CampNouLockup } from './components/ClubLogos';

const STORAGE_KEY = 'camp_nou_held_seats_v1';
const PROFILE_STORAGE_KEY = 'camp_nou_user_profile_v1';
const GLASS_THEME_STORAGE_KEY = 'camp_nou_glass_theme_v2';

const DEFAULT_USER_PROFILE: UserProfile = {
  name: 'Culé Supporter',
  email: '',
  memberId: 'FCB-2026-1899',
  favoriteStand: 'Tribuna (Main Stand)',
  membershipTier: 'Culé Guest',
};

type BookingPartyMode = 'single' | 'group';

interface TicketModalSession {
  matchId: string;
  seatIds: string[];
  alreadyBooked: boolean;
  initialIndex: number;
}

const MAX_GROUP_SEATS = 8;
const WEATHER_CYCLE_ORDER: WeatherMode[] = ['clear', 'rain', 'snow'];
const WEATHER_CYCLE_INTERVAL_MS = 25_000;

function resolveSeatItem(seatId: string): TicketSeatItem | null {
  const secId = seatId.split('-')[0];
  const section = getSectionById(secId);
  if (!section) return null;
  const seat = section.seats.find((s) => s.id === seatId);
  if (!seat) return null;
  return { section, seat };
}

function formatGroupSeatSummary(items: TicketSeatItem[]): string {
  if (items.length === 0) return 'Shared block pitch view';
  const secIds = Array.from(new Set(items.map((i) => i.section.id)));
  if (secIds.length === 1) {
    const rows = Array.from(new Set(items.map((i) => i.seat.row)));
    if (rows.length === 1) {
      const seatNums = items.map((i) => i.seat.seat).join(', ');
      return `Row ${rows[0]} · Seats ${seatNums}`;
    }
    return items
      .slice(0, 3)
      .map((i) => `R${i.seat.row} S${i.seat.seat}`)
      .join(' · ') + (items.length > 3 ? ` +${items.length - 3}` : '');
  }
  return `Sections ${secIds.join(', ')} · ${items.length} seats`;
}

export default function App() {
  const [viewMode, setViewMode] = useState<ViewMode>('overview');
  const [bookingMode, setBookingMode] = useState<BookingPartyMode>('single');
  const [selectedMatchId, setSelectedMatchId] = useState<string>(DEFAULT_MATCH_ID);
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null);
  const [activeSeatId, setActiveSeatId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('tickets');
  const [matchPickerOpen, setMatchPickerOpen] = useState(false);
  const [modalSession, setModalSession] = useState<TicketModalSession | null>(null);
  const [cartKeys, setCartKeys] = useState<Set<string>>(() => new Set());
  const [hoverAnchor, setHoverAnchor] = useState<HoverAnchor | null>(null);
  const [roofOpen, setRoofOpen] = useState(false);
  const [sprinklersOn, setSprinklersOn] = useState(true);
  const [mowersOn, setMowersOn] = useState(true);
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDayMode>('night');
  const [glassTheme, setGlassTheme] = useState<GlassTheme>(() => {
    try {
      const saved = window.localStorage.getItem(GLASS_THEME_STORAGE_KEY);
      if (saved === 'classic' || saved === 'liquid') return saved;
    } catch {
      // ignore storage errors
    }
    return 'liquid';
  });
  const [weatherMode, setWeatherMode] = useState<WeatherMode>('clear');
  const [autoWeatherCycle, setAutoWeatherCycle] = useState(true);
  const [isAnthemPlaying, setIsAnthemPlaying] = useState(false);
  const [resetToken, setResetToken] = useState(0);

  useEffect(() => {
    document.documentElement.dataset.glassTheme = glassTheme;
    try {
      window.localStorage.setItem(GLASS_THEME_STORAGE_KEY, glassTheme);
    } catch {
      // ignore storage errors
    }
  }, [glassTheme]);

  const anthemAudioRef = useRef<HTMLAudioElement | null>(null);
  const anthemUserPausedRef = useRef(false);

  // Automatic 1-minute weather cycle: Clear -> Light Rain -> Light Snow -> Clear
  useEffect(() => {
    if (!autoWeatherCycle) return;
    const timer = window.setInterval(() => {
      setWeatherMode((prev) => {
        const idx = WEATHER_CYCLE_ORDER.indexOf(prev);
        return WEATHER_CYCLE_ORDER[(idx + 1) % WEATHER_CYCLE_ORDER.length];
      });
    }, WEATHER_CYCLE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [autoWeatherCycle]);

  const handleSelectWeatherMode = useCallback((mode: WeatherMode) => {
    setWeatherMode(mode);
    setAutoWeatherCycle(false);
  }, []);

  const handleToggleAutoWeather = useCallback(() => {
    setAutoWeatherCycle((v) => !v);
  }, []);

  // Initialize FC Barcelona stadium anthem audio (autoplays on load if permitted, otherwise on first tap / canopy open)
  useEffect(() => {
    const audio = new Audio('/assets/aistudio/Acapella_de3c66ff.m4a');
    audio.loop = true;
    audio.preload = 'metadata';
    audio.volume = 0.68;
    anthemAudioRef.current = audio;

    const syncPlayingState = () => {
      setIsAnthemPlaying(!audio.paused && !audio.ended);
    };

    const cleanupGestureListeners = () => {
      window.removeEventListener('pointerdown', onFirstGesture, true);
      window.removeEventListener('keydown', onFirstGesture, true);
    };

    const tryAutoPlay = () => {
      if (anthemUserPausedRef.current) return;
      audio
        .play()
        .then(() => {
          setIsAnthemPlaying(true);
          cleanupGestureListeners();
        })
        .catch(() => {
          setIsAnthemPlaying(false);
        });
    };

    function onFirstGesture(ev: Event) {
      const target = ev.target as HTMLElement | null;
      if (target?.closest?.('[data-anthem-toggle="true"]')) return;
      if (!anthemUserPausedRef.current && audio.paused) {
        tryAutoPlay();
      }
    }

    audio.addEventListener('play', syncPlayingState);
    audio.addEventListener('pause', syncPlayingState);
    audio.addEventListener('ended', syncPlayingState);

    tryAutoPlay();
    window.addEventListener('pointerdown', onFirstGesture, true);
    window.addEventListener('keydown', onFirstGesture, true);

    return () => {
      window.removeEventListener('pointerdown', onFirstGesture, true);
      window.removeEventListener('keydown', onFirstGesture, true);
      audio.removeEventListener('play', syncPlayingState);
      audio.removeEventListener('pause', syncPlayingState);
      audio.removeEventListener('ended', syncPlayingState);
      audio.pause();
      audio.src = '';
      anthemAudioRef.current = null;
    };
  }, []);

  const ensureAnthemPlaying = useCallback(() => {
    const audio = anthemAudioRef.current;
    if (!audio || anthemUserPausedRef.current || !audio.paused) return;
    audio
      .play()
      .then(() => setIsAnthemPlaying(true))
      .catch(() => {});
  }, []);

  const handleToggleAnthem = useCallback(() => {
    const audio = anthemAudioRef.current;
    if (!audio) return;
    if (!audio.paused) {
      anthemUserPausedRef.current = true;
      audio.pause();
      setIsAnthemPlaying(false);
    } else {
      anthemUserPausedRef.current = false;
      audio
        .play()
        .then(() => setIsAnthemPlaying(true))
        .catch(() => setIsAnthemPlaying(false));
    }
  }, []);

  // Persisted booked keys (`${matchId}__${seatId}`) in localStorage; migrates legacy plain seatIds seamlessly
  const [bookedKeys, setBookedKeys] = useState<Set<string>>(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) {
          return new Set(
            arr
              .filter((x): x is string => typeof x === 'string')
              .map((k) => (k.includes('__') ? k : makeBookingKey(DEFAULT_MATCH_ID, k)))
          );
        }
      }
    } catch {
      // ignore storage errors
    }
    return new Set();
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify([...bookedKeys]));
    } catch {
      // ignore storage errors
    }
  }, [bookedKeys]);

  // Persisted supporter profile details (local for now, ready for future account sync)
  const [userProfile, setUserProfile] = useState<UserProfile>(() => {
    try {
      const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return {
            name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name : DEFAULT_USER_PROFILE.name,
            email: typeof parsed.email === 'string' ? parsed.email : DEFAULT_USER_PROFILE.email,
            memberId:
              typeof parsed.memberId === 'string' && parsed.memberId.trim()
                ? parsed.memberId
                : DEFAULT_USER_PROFILE.memberId,
            favoriteStand:
              typeof parsed.favoriteStand === 'string' && parsed.favoriteStand.trim()
                ? parsed.favoriteStand
                : DEFAULT_USER_PROFILE.favoriteStand,
            membershipTier:
              parsed.membershipTier === 'Culé Premium' || parsed.membershipTier === 'Socio Member'
                ? parsed.membershipTier
                : 'Culé Guest',
          };
        }
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_USER_PROFILE;
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(userProfile));
    } catch {
      // ignore storage errors
    }
  }, [userProfile]);

  const selectedMatch = useMemo(() => getMatchById(selectedMatchId), [selectedMatchId]);

  // Seat IDs held strictly for the currently selected match fixture (drives 3D chair colors)
  const currentMatchHeldSeatIds = useMemo(() => {
    const out = new Set<string>();
    for (const key of bookedKeys) {
      const { matchId, seatId } = parseBookingKey(key);
      if (matchId === selectedMatchId) out.add(seatId);
    }
    return out;
  }, [bookedKeys, selectedMatchId]);

  const ticketCountByMatch = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const key of bookedKeys) {
      const { matchId } = parseBookingKey(key);
      counts[matchId] = (counts[matchId] ?? 0) + 1;
    }
    return counts;
  }, [bookedKeys]);

  // Pending group seat IDs for the currently selected match (highlighted royal sky-blue in 3D)
  const currentMatchCartSeatIds = useMemo(() => {
    const out = new Set<string>();
    for (const key of cartKeys) {
      const { matchId, seatId } = parseBookingKey(key);
      if (matchId === selectedMatchId && !currentMatchHeldSeatIds.has(seatId)) {
        out.add(seatId);
      }
    }
    return out;
  }, [cartKeys, selectedMatchId, currentMatchHeldSeatIds]);

  const currentMatchCartItems = useMemo<TicketSeatItem[]>(() => {
    const list: TicketSeatItem[] = [];
    for (const seatId of currentMatchCartSeatIds) {
      const resolved = resolveSeatItem(seatId);
      if (resolved) list.push(resolved);
    }
    return list.sort((a, b) => {
      if (a.section.id !== b.section.id) {
        return a.section.id.localeCompare(b.section.id, undefined, { numeric: true });
      }
      if (a.seat.row !== b.seat.row) return a.seat.row - b.seat.row;
      return a.seat.seat - b.seat.seat;
    });
  }, [currentMatchCartSeatIds]);

  const currentMatchCartTotal = useMemo(
    () =>
      currentMatchCartItems.reduce(
        (sum, item) => sum + getMatchTicketPrice(item.seat.price, selectedMatch),
        0
      ),
    [currentMatchCartItems, selectedMatch]
  );

  const modalMatch = useMemo(
    () => (modalSession ? getMatchById(modalSession.matchId) : selectedMatch),
    [modalSession, selectedMatch]
  );

  const modalItems = useMemo<TicketSeatItem[]>(() => {
    if (!modalSession) return [];
    const list: TicketSeatItem[] = [];
    for (const seatId of modalSession.seatIds) {
      const resolved = resolveSeatItem(seatId);
      if (resolved) list.push(resolved);
    }
    return list;
  }, [modalSession]);

  const ticketModalOpen = modalSession !== null && modalItems.length > 0;

  const activeSection = useMemo(
    () => getSectionById(activeSectionId),
    [activeSectionId]
  );

  const activeSeat = useMemo(() => {
    if (!activeSection || !activeSeatId) return undefined;
    return activeSection.seats.find((s) => s.id === activeSeatId);
  }, [activeSection, activeSeatId]);

  const previewSection = useMemo(() => {
    if (viewMode === 'overview') {
      return hoverAnchor?.section ?? getSectionById('205') ?? ARENA_SECTIONS[0];
    }
    return activeSection ?? getSectionById('205') ?? ARENA_SECTIONS[0];
  }, [viewMode, hoverAnchor, activeSection]);

  const isSeatHeld = activeSeat ? currentMatchHeldSeatIds.has(activeSeat.id) : false;

  const handleOpenRoof = useCallback(() => {
    setRoofOpen(true);
    ensureAnthemPlaying();
  }, [ensureAnthemPlaying]);

  const handleToggleRoof = useCallback(() => {
    setRoofOpen((prev) => {
      const next = !prev;
      if (next) {
        ensureAnthemPlaying();
      } else {
        setHoverAnchor(null);
        setActiveSeatId(null);
        setActiveSectionId(null);
        setViewMode('overview');
        setResetToken((n) => n + 1);
      }
      return next;
    });
  }, [ensureAnthemPlaying]);

  const handleToggleSprinklers = useCallback(() => {
    setSprinklersOn((prev) => {
      const next = !prev;
      if (next) setRoofOpen(true);
      return next;
    });
  }, []);

  const handleToggleMowers = useCallback(() => {
    setMowersOn((prev) => {
      const next = !prev;
      if (next) setRoofOpen(true);
      return next;
    });
  }, []);

  const handleSelectSection = useCallback((sectionId: string) => {
    setRoofOpen(true);
    setActiveSectionId(sectionId);
    setActiveSeatId(null);
    setViewMode('section');
    setHoverAnchor(null);
  }, []);

  const toggleSeatInCart = useCallback((matchId: string, seatId: string) => {
    const key = makeBookingKey(matchId, seatId);
    setCartKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        let countForMatch = 0;
        for (const existing of next) {
          if (parseBookingKey(existing).matchId === matchId) countForMatch += 1;
        }
        if (countForMatch < MAX_GROUP_SEATS) {
          next.add(key);
        }
      }
      return next;
    });
  }, []);

  const handleClearCurrentCart = useCallback(() => {
    setCartKeys((prev) => {
      const next = new Set<string>();
      for (const key of prev) {
        if (parseBookingKey(key).matchId !== selectedMatchId) {
          next.add(key);
        }
      }
      return next;
    });
  }, [selectedMatchId]);

  const handleSelectSeat = useCallback(
    (sectionId: string, seatId: string) => {
      // In Group mode inside Section View, tapping open seats selects/deselects them right on the block grid (no single seat POV)
      if (bookingMode === 'group' && viewMode === 'section' && !currentMatchHeldSeatIds.has(seatId)) {
        toggleSeatInCart(selectedMatchId, seatId);
        return;
      }
      setRoofOpen(true);
      setActiveSectionId(sectionId);
      setActiveSeatId(seatId);
      setViewMode('seat');
      setHoverAnchor(null);
    },
    [bookingMode, viewMode, currentMatchHeldSeatIds, selectedMatchId, toggleSeatInCart]
  );

  const handleOpenBlockView = useCallback(() => {
    if (!activeSectionId) return;
    setRoofOpen(true);
    setActiveSeatId(null);
    setHoverAnchor(null);
    setViewMode('blockView');
  }, [activeSectionId]);

  const handleJumpToBookedSeat = useCallback((matchId: string, sectionId: string, seatId: string) => {
    setRoofOpen(true);
    setSelectedMatchId(matchId);
    setActiveSectionId(sectionId);
    setActiveSeatId(seatId);
    setViewMode('seat');
    setHoverAnchor(null);
  }, []);

  const handleBack = useCallback(() => {
    setHoverAnchor(null);
    if (viewMode === 'seat' || viewMode === 'blockView') {
      setActiveSeatId(null);
      setViewMode('section');
    } else if (viewMode === 'section') {
      setActiveSectionId(null);
      setActiveSeatId(null);
      setViewMode('overview');
      setResetToken((n) => n + 1);
    } else {
      setDrawerTab('sections');
      setDrawerOpen(true);
    }
  }, [viewMode]);

  const handleTitleClick = useCallback(() => {
    setHoverAnchor(null);
    setActiveSeatId(null);
    setActiveSectionId(null);
    setViewMode('overview');
    setResetToken((n) => n + 1);
  }, []);

  const handleOpenCartCheckout = useCallback(() => {
    if (currentMatchCartItems.length === 0) return;
    setModalSession({
      matchId: selectedMatchId,
      seatIds: currentMatchCartItems.map((i) => i.seat.id),
      alreadyBooked: false,
      initialIndex: 0,
    });
  }, [currentMatchCartItems, selectedMatchId]);

  const handleOpenBookingModal = useCallback(() => {
    if (!activeSeat) return;
    if (isSeatHeld) {
      const matchBookedIds = [...currentMatchHeldSeatIds];
      const idx = Math.max(0, matchBookedIds.indexOf(activeSeat.id));
      setModalSession({
        matchId: selectedMatchId,
        seatIds: matchBookedIds.length > 0 ? matchBookedIds : [activeSeat.id],
        alreadyBooked: true,
        initialIndex: idx,
      });
      return;
    }

    setModalSession({
      matchId: selectedMatchId,
      seatIds: [activeSeat.id],
      alreadyBooked: false,
      initialIndex: 0,
    });
  }, [activeSeat, isSeatHeld, currentMatchHeldSeatIds, selectedMatchId]);

  const handleViewTicket = useCallback(
    (matchId: string, sectionId: string, seatId: string) => {
      setRoofOpen(true);
      setSelectedMatchId(matchId);
      setActiveSectionId(sectionId);
      setActiveSeatId(seatId);
      setViewMode('seat');
      setHoverAnchor(null);

      const matchBookedIds: string[] = [];
      for (const key of bookedKeys) {
        const parsed = parseBookingKey(key);
        if (parsed.matchId === matchId) matchBookedIds.push(parsed.seatId);
      }
      if (!matchBookedIds.includes(seatId)) matchBookedIds.push(seatId);
      const initialIndex = Math.max(0, matchBookedIds.indexOf(seatId));

      setModalSession({
        matchId,
        seatIds: matchBookedIds,
        alreadyBooked: true,
        initialIndex,
      });
    },
    [bookedKeys]
  );

  const handleConfirmBookings = useCallback((matchId: string, seatIds: string[]) => {
    setBookedKeys((prev) => {
      const next = new Set(prev);
      for (const seatId of seatIds) {
        next.add(makeBookingKey(matchId, seatId));
      }
      return next;
    });
    setCartKeys((prev) => {
      const next = new Set(prev);
      for (const seatId of seatIds) {
        next.delete(makeBookingKey(matchId, seatId));
      }
      return next;
    });
  }, []);

  const handleRemovePendingModalSeat = useCallback((seatId: string) => {
    setModalSession((prev) => {
      if (!prev) return null;
      const key = makeBookingKey(prev.matchId, seatId);
      setCartKeys((cartPrev) => {
        const nextCart = new Set(cartPrev);
        nextCart.delete(key);
        return nextCart;
      });
      const remaining = prev.seatIds.filter((id) => id !== seatId);
      if (remaining.length === 0) return null;
      return {
        ...prev,
        seatIds: remaining,
        initialIndex: Math.min(prev.initialIndex, remaining.length - 1),
      };
    });
  }, []);

  const handleReleaseMatchSeat = useCallback((matchId: string, seatId: string) => {
    const key = makeBookingKey(matchId, seatId);
    setBookedKeys((prev) => {
      const next = new Set(prev);
      next.delete(key);
      return next;
    });
    setModalSession((prev) => {
      if (!prev || prev.matchId !== matchId) return prev;
      const remaining = prev.seatIds.filter((id) => id !== seatId);
      if (remaining.length === 0) return null;
      return {
        ...prev,
        seatIds: remaining,
        initialIndex: Math.min(prev.initialIndex, remaining.length - 1),
      };
    });
  }, []);

  const handleReleaseByKey = useCallback((bookingKey: string) => {
    setBookedKeys((prev) => {
      const next = new Set(prev);
      next.delete(bookingKey);
      return next;
    });
  }, []);

  return (
    <div
      className={`relative h-screen w-screen overflow-hidden text-[#f4f6fa] transition-colors duration-700 ${
        timeOfDay === 'day' ? 'bg-[#2867b5]' : 'bg-[#101c31]'
      }`}
    >
      {/* Isolated Full-Viewport 3D Camp Nou Canvas */}
      <ArenaViewport
        viewMode={viewMode}
        activeSectionId={activeSectionId}
        activeSeatId={activeSeatId}
        heldSeatIds={currentMatchHeldSeatIds}
        selectedSeatIds={currentMatchCartSeatIds}
        matchTime={selectedMatch.time}
        timeOfDay={timeOfDay}
        weatherMode={weatherMode}
        roofOpen={roofOpen}
        sprinklersOn={sprinklersOn}
        mowersOn={mowersOn}
        onOpenRoof={handleOpenRoof}
        onHoverChange={setHoverAnchor}
        onSelectSection={handleSelectSection}
        onSelectSeat={handleSelectSeat}
        resetToken={resetToken}
      />

      {/* Top Gradient Readability Scrim */}
      <div
        className={`pointer-events-none fixed inset-x-0 top-0 z-10 h-24 transition-opacity duration-700 ${
          viewMode === 'seat' || viewMode === 'blockView'
            ? 'opacity-35'
            : 'opacity-100'
        } ${
          timeOfDay === 'day'
            ? 'bg-gradient-to-b from-[#0b1f3b]/42 via-[#0b1f3b]/14 to-transparent'
            : 'bg-gradient-to-b from-[#081020]/78 via-[#081020]/32 to-transparent'
        }`}
      />

      {/* Bottom Gradient Readability Scrim */}
      <div
        className={`pointer-events-none fixed inset-x-0 bottom-0 z-10 h-28 transition-opacity duration-700 ${
          timeOfDay === 'day'
            ? 'bg-gradient-to-t from-[#0b1c34]/58 via-[#0b1c34]/22 to-transparent'
            : 'bg-gradient-to-t from-[#081020]/84 via-[#081020]/36 to-transparent'
        }`}
      />

      {/* Top Navigation Header — Floating iOS 26 Liquid Glass controls */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-20 px-3 pt-3 sm:px-7 sm:pt-5">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          {/* Left: Section list (Overview) / Back (Deeper views) */}
          <div className="pointer-events-auto flex items-center justify-start">
            <button
              type="button"
              onClick={handleBack}
              aria-label={viewMode === 'overview' ? 'Section list' : 'Back'}
              className="ios-glass-pill flex h-9 items-center gap-2 whitespace-nowrap rounded-full px-3.5 text-xs font-medium tracking-wide text-white hover:text-[#ffe066] sm:h-auto sm:px-4 sm:py-2"
            >
              {viewMode === 'overview' ? (
                <>
                  <Menu className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" />
                  <span className="hidden sm:inline">Section list</span>
                  {bookedKeys.size > 0 && (
                    <span className="hidden rounded-full bg-[#f2b705]/25 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[#ffe066] sm:inline">
                      {bookedKeys.size}
                    </span>
                  )}
                </>
              ) : viewMode === 'section' ? (
                <>
                  <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
                  <span className="sm:hidden">Back</span>
                  <span className="hidden sm:inline">All sections</span>
                </>
              ) : (
                <>
                  <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
                  <span>Section {activeSectionId}</span>
                </>
              )}
            </button>
          </div>

          {/* Center: Camp Nou Logo in Overview; Single/Group switcher in Section View; completely clear in Seat/Block View */}
          {viewMode === 'overview' ? (
            <button
              type="button"
              onClick={handleTitleClick}
              className="ios-glass-pill pointer-events-auto flex items-center justify-center rounded-full px-3.5 py-1.5 sm:px-5 sm:py-2"
            >
              <CampNouLockup />
            </button>
          ) : viewMode === 'section' ? (
            <div
              role="group"
              aria-label="Booking mode"
              className="ios-glass-card pointer-events-auto inline-flex items-center gap-1 rounded-full p-1"
            >
              <button
                type="button"
                onClick={() => setBookingMode('single')}
                aria-pressed={bookingMode === 'single'}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold tracking-wide transition-all ${
                  bookingMode === 'single'
                    ? 'ios-glass-cta-gold'
                    : 'text-white/80 hover:bg-white/14 hover:text-white'
                }`}
              >
                <User className="h-3.5 w-3.5" />
                <span>Single</span>
              </button>
              <button
                type="button"
                onClick={() => setBookingMode('group')}
                aria-pressed={bookingMode === 'group'}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold tracking-wide transition-all ${
                  bookingMode === 'group'
                    ? 'ios-glass-cta-blue'
                    : 'text-white/80 hover:bg-white/14 hover:text-white'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                <span>Group</span>
                {currentMatchCartItems.length > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums leading-none ${
                      bookingMode === 'group'
                        ? 'bg-white/25 text-white'
                        : 'bg-[#2689ff]/35 text-sky-100'
                    }`}
                  >
                    {currentMatchCartItems.length}
                  </span>
                )}
              </button>
            </div>
          ) : (
            <div />
          )}

          {/* Right: Match Selector & Profile/Controls — Overview only so deeper views stay uncluttered */}
          {viewMode === 'overview' ? (
            <div className="pointer-events-auto flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setDrawerTab('tickets');
                  setDrawerOpen(true);
                }}
                aria-label="My tickets"
                className={`relative flex h-9 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold sm:hidden ${
                  bookedKeys.size > 0
                    ? 'ios-glass-pill-gold text-[#ffe37d]'
                    : 'ios-glass-pill text-white'
                }`}
              >
                <Ticket className="h-4 w-4" />
                {bookedKeys.size > 0 && (
                  <span className="rounded-full bg-[#f2b705] px-1.5 py-0.5 text-[9.5px] font-bold tabular-nums leading-none text-[#09111f]">
                    {bookedKeys.size}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setMatchPickerOpen(true)}
                className="ios-glass-pill hidden items-center gap-3 rounded-full px-4 py-2 text-right sm:flex"
              >
                <div>
                  <div className="whitespace-nowrap text-xs font-semibold text-white">
                    FC Barcelona <span className="mx-1 text-white/60">v</span> {selectedMatch.opponent}
                  </div>
                  <div className="mt-0.5 whitespace-nowrap text-[10.5px] tabular-nums text-white/75">
                    {selectedMatch.dateLabel}, {selectedMatch.time} · {selectedMatch.competition}
                  </div>
                </div>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/14 text-[#ffd859]">
                  <ChevronDown className="h-3.5 w-3.5" />
                </span>
              </button>

              {/* Profile & Stadium Controls Side Drawer Trigger */}
              <button
                type="button"
                onClick={() => {
                  setDrawerTab('profile');
                  setDrawerOpen(true);
                }}
                aria-label="Open profile and stadium controls"
                title="Profile & Stadium Controls"
                className="ios-glass-pill flex h-9 items-center gap-2 whitespace-nowrap rounded-full pl-1.5 pr-2.5 text-xs font-medium text-white sm:h-11 sm:pl-1.5 sm:pr-3.5"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#f2b705]/75 bg-gradient-to-br from-[#1b2c59] to-[#7a1631] font-display text-xs font-bold tracking-wider text-[#f6cf59] shadow-sm sm:h-7 sm:w-7">
                  {getUserInitials(userProfile.name)}
                </span>
                <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-white/85" />
                <span className="hidden lg:inline">Controls</span>
              </button>
            </div>
          ) : (
            <div />
          )}
        </div>

        {/* Sleek Mobile Match Date Selector Pill right beneath the navbar (Overview only) */}
        {viewMode === 'overview' && (
          <div className="mt-2.5 flex justify-center sm:hidden">
            <button
              type="button"
              onClick={() => setMatchPickerOpen(true)}
              className="ios-glass-pill pointer-events-auto inline-flex max-w-full items-center gap-2 rounded-full px-3.5 py-1.5 text-[11px] font-medium text-white"
            >
              <Calendar className="h-3.5 w-3.5 shrink-0 text-[#ffd859]" />
              <span className="truncate font-semibold">Barça v {selectedMatch.opponent}</span>
              <span className="text-white/40">·</span>
              <span className="shrink-0 tabular-nums text-white/80">{selectedMatch.shortDate}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#ffd859]" />
            </button>
          </div>
        )}
      </header>

      {/* Floating 3D-Anchored Hover Callout — Overview Mode (Green / Yellow / Red cinema availability) */}
      {viewMode === 'overview' &&
        hoverAnchor?.section &&
        !ticketModalOpen &&
        !matchPickerOpen &&
        (() => {
          const avail = getSectionAvailability(hoverAnchor.section, currentMatchHeldSeatIds);
          return (
            <div
              style={{
                transform: `translate(${Math.round(hoverAnchor.x)}px, ${Math.round(hoverAnchor.y)}px) translate(-50%, -115%)`,
              }}
              className="pointer-events-none fixed left-0 top-0 z-20 will-change-transform"
            >
              <div
                className={`ios-glass-card min-w-[202px] rounded-[24px] px-4 py-2.5 text-center ${avail.calloutBorderClass}`}
              >
                <div className="flex items-center justify-center gap-2">
                  <span className="font-display text-3xl font-bold leading-none tabular-nums text-white">
                    {hoverAnchor.section.id}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9.5px] font-semibold tracking-[0.04em] ${avail.badgeClass}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${avail.dotClass}`} />
                    {avail.label}
                  </span>
                </div>
                <div className="mt-1 text-[10px] font-medium tracking-[0.08em] text-white/85">
                  {hoverAnchor.section.zoneLabel}
                </div>
                <div className={`mt-0.5 text-[11px] font-medium tabular-nums ${avail.textClass}`}>
                  {avail.remainingCount} seats left · from $
                  {getMatchTicketPrice(hoverAnchor.section.price, selectedMatch)}
                </div>
              </div>
            </div>
          );
        })()}

      {/* Floating 3D-Anchored Hover Callout — Section Mode */}
      {viewMode === 'section' && hoverAnchor?.seat && hoverAnchor.section && !ticketModalOpen && !matchPickerOpen && (
        <div
          style={{
            transform: `translate(${Math.round(hoverAnchor.x)}px, ${Math.round(hoverAnchor.y)}px) translate(-50%, -120%)`,
          }}
          className="pointer-events-none fixed left-0 top-0 z-20 will-change-transform"
        >
          <div className="ios-glass-card min-w-[132px] rounded-[22px] px-3.5 py-2 text-center">
            <div className="text-[10px] font-medium tracking-[0.08em] tabular-nums text-white/80">
              ROW {hoverAnchor.seat.row}, SEAT {hoverAnchor.seat.seat}
            </div>
            <div className="mt-0.5 font-display text-xl font-bold leading-tight tabular-nums text-white">
              {currentMatchHeldSeatIds.has(hoverAnchor.seat.id)
                ? 'BOOKED'
                : currentMatchCartSeatIds.has(hoverAnchor.seat.id)
                ? `SELECTED · $${getMatchTicketPrice(hoverAnchor.seat.price, selectedMatch)}`
                : hoverAnchor.seat.status === 'available'
                ? `$${getMatchTicketPrice(hoverAnchor.seat.price, selectedMatch)}`
                : 'TAKEN'}
            </div>
            {bookingMode === 'group' &&
              hoverAnchor.seat.status === 'available' &&
              !currentMatchHeldSeatIds.has(hoverAnchor.seat.id) && (
                <div className="mt-0.5 text-[9.5px] font-semibold tracking-[0.06em] text-sky-200">
                  {currentMatchCartSeatIds.has(hoverAnchor.seat.id)
                    ? 'Tap to remove'
                    : 'Tap to add to group'}
                </div>
              )}
          </div>
        </div>
      )}

      {/* Bottom Contextual Readout & Booking Bar */}
      <footer
        className={`pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-end justify-end gap-3 px-4 pb-4 sm:flex-row sm:items-end sm:px-7 sm:pb-6 ${
          viewMode === 'overview' ? 'sm:justify-between' : 'sm:justify-end'
        }`}
      >
        {/* Overview-only quick actions (hidden in section, seat, and block views) */}
        {viewMode === 'overview' && (
          <div className="pointer-events-auto hidden items-center gap-2.5 sm:flex">
            <button
              type="button"
              onClick={() => {
                setDrawerTab('tickets');
                setDrawerOpen(true);
              }}
              className={`flex items-center gap-2.5 whitespace-nowrap rounded-full px-5 py-2.5 text-xs font-semibold tracking-wide ${
                bookedKeys.size > 0
                  ? 'ios-glass-pill-gold text-white'
                  : 'ios-glass-pill text-white/95 hover:text-[#ffe066]'
              }`}
            >
              <Ticket className={`h-4 w-4 ${bookedKeys.size > 0 ? 'text-[#ffe066]' : ''}`} />
              <span>My tickets</span>
              {bookedKeys.size > 0 && (
                <span className="rounded-full bg-[#f2b705] px-2 py-0.5 text-[10.5px] font-bold tabular-nums leading-none text-[#09111f]">
                  {bookedKeys.size}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                ensureAnthemPlaying();
                handleSelectSection('V2');
              }}
              className={`flex items-center gap-2 whitespace-nowrap rounded-full px-4 py-2.5 text-xs font-semibold tracking-wide ${
                activeSection?.tier === 'vip'
                  ? 'ios-glass-cta-gold'
                  : 'ios-glass-pill-gold text-[#ffe484]'
              }`}
            >
              <Crown className="h-3.5 w-3.5" />
              <span>VIP Lounge</span>
            </button>

            {/* Pending Group Cart Pill in Overview mode so users never lose track of picked seats */}
            {currentMatchCartItems.length > 0 && (
              <div className="ios-glass-card flex items-center gap-1.5 rounded-full border-sky-300/60 p-1 pl-3">
                <ShoppingBag className="h-3.5 w-3.5 text-sky-200" />
                <span className="whitespace-nowrap text-xs font-semibold tabular-nums text-white">
                  {currentMatchCartItems.length}{' '}
                  {currentMatchCartItems.length === 1 ? 'seat' : 'seats'}
                </span>
                <span className="text-xs font-bold tabular-nums text-[#ffe066]">
                  ${currentMatchCartTotal}
                </span>
                <button
                  type="button"
                  onClick={handleClearCurrentCart}
                  aria-label="Clear selected group seats"
                  className="flex h-6 w-6 items-center justify-center rounded-full text-white/75 transition-colors hover:bg-white/16 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleOpenCartCheckout}
                  className="ios-glass-cta-gold whitespace-nowrap rounded-full px-3.5 py-1.5 font-display text-sm font-bold tracking-[0.06em]"
                >
                  BOOK {currentMatchCartItems.length}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Mobile Group Cart Pill when in overview mode */}
        {viewMode === 'overview' && currentMatchCartItems.length > 0 && (
          <div className="ios-glass-card pointer-events-auto flex items-center gap-2 rounded-full border-sky-300/60 p-1 pl-3 sm:hidden">
            <ShoppingBag className="h-3.5 w-3.5 text-sky-200" />
            <span className="text-xs font-semibold tabular-nums text-white">
              {currentMatchCartItems.length} {currentMatchCartItems.length === 1 ? 'seat' : 'seats'} ·{' '}
              <span className="text-[#ffe066]">${currentMatchCartTotal}</span>
            </span>
            <button
              type="button"
              onClick={handleClearCurrentCart}
              aria-label="Clear selected seats"
              className="flex h-6 w-6 items-center justify-center rounded-full text-white/75 hover:bg-white/16 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleOpenCartCheckout}
              className="ios-glass-cta-gold rounded-full px-3.5 py-1.5 font-display text-sm font-bold tracking-[0.06em]"
            >
              BOOK {currentMatchCartItems.length}
            </button>
          </div>
        )}

        <div className="ios-glass-card pointer-events-auto flex flex-wrap items-center justify-end gap-3 rounded-[26px] px-4 py-2.5 sm:gap-5 sm:px-5 sm:py-3">
          {viewMode === 'seat' && activeSection && activeSeat ? (
            <>
              <div className="flex items-center gap-3 text-left">
                <div className="font-display text-3xl font-bold leading-[0.88] tabular-nums text-white sm:text-[40px]">
                  {activeSection.id}
                </div>
                <div>
                  <div className="text-xs font-semibold tracking-[0.06em] tabular-nums text-white">
                    ROW {activeSeat.row}, SEAT {activeSeat.seat}
                  </div>
                  <div className="text-[11px] text-white/75">
                    {activeSection.name}, {TIER_CONFIGS[activeSection.tier].label}
                  </div>
                </div>
              </div>

              <div className="hidden text-[11px] text-white/70 md:block">
                Drag to look around
              </div>

              <button
                type="button"
                onClick={handleOpenBookingModal}
                className={`flex items-center gap-2 whitespace-nowrap rounded-full px-5 py-2.5 font-display text-base font-bold tracking-[0.06em] ${
                  isSeatHeld
                    ? 'ios-glass-pill border-emerald-400/65 bg-emerald-500/24 text-emerald-100 hover:bg-emerald-500/34'
                    : 'ios-glass-cta-gold'
                }`}
              >
                {isSeatHeld ? (
                  <>
                    <Check className="h-4 w-4" />
                    <span>VIEW TICKET</span>
                    <span className="tabular-nums opacity-90">
                      ${getMatchTicketPrice(activeSeat.price, selectedMatch)}
                    </span>
                  </>
                ) : (
                  <>
                    <span>BOOK THIS SEAT</span>
                    <span className="tabular-nums">
                      ${getMatchTicketPrice(activeSeat.price, selectedMatch)}
                    </span>
                  </>
                )}
              </button>
            </>
          ) : viewMode === 'blockView' && activeSection ? (
            /* SHARED GROUP BLOCK VIEW — Looking out over the Camp Nou pitch from the selected block */
            <>
              <div className="flex items-center gap-3 text-left">
                <div className="font-display text-3xl font-bold leading-[0.88] tabular-nums text-white sm:text-[40px]">
                  {activeSection.id}
                </div>
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold tracking-[0.06em] text-white">
                    <Users className="h-3.5 w-3.5 text-sky-200" />
                    <span>
                      BLOCK VIEW
                      {currentMatchCartItems.length > 0
                        ? ` · ${currentMatchCartItems.length} ${
                            currentMatchCartItems.length === 1 ? 'SEAT' : 'SEATS'
                          }`
                        : ''}
                    </span>
                  </div>
                  <div className="text-[11px] tabular-nums text-white/75">
                    {currentMatchCartItems.length > 0
                      ? formatGroupSeatSummary(currentMatchCartItems)
                      : `${activeSection.name}, ${TIER_CONFIGS[activeSection.tier].label}`}
                  </div>
                </div>
              </div>

              <div className="hidden text-[11px] text-white/70 md:block">
                Drag to look around pitch
              </div>

              <div className="flex items-center gap-2">
                {currentMatchCartItems.length > 0 ? (
                  <button
                    type="button"
                    onClick={handleOpenCartCheckout}
                    className="ios-glass-cta-gold flex items-center gap-2 whitespace-nowrap rounded-full px-5 py-2.5 font-display text-base font-bold tracking-[0.06em]"
                  >
                    <span>
                      BOOK {currentMatchCartItems.length}{' '}
                      {currentMatchCartItems.length === 1 ? 'SEAT' : 'SEATS'}
                    </span>
                    <span className="tabular-nums">${currentMatchCartTotal}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setViewMode('section')}
                    className="ios-glass-pill whitespace-nowrap rounded-full px-4 py-2 text-xs font-semibold text-white"
                  >
                    Pick seats
                  </button>
                )}
              </div>
            </>
          ) : viewMode === 'overview' && !roofOpen ? (
            <button
              type="button"
              onClick={handleOpenRoof}
              className="flex items-center gap-3.5 text-left"
            >
              <div className="font-display text-2xl font-bold leading-none tracking-[0.04em] text-[#ffe066] sm:text-3xl">
                CAMP NOU
              </div>
              <div>
                <div className="text-xs font-semibold tracking-[0.06em] text-white">
                  RETRACTABLE ARENA CANOPY
                </div>
                <div className="text-[11px] text-white/75">
                  Tap anywhere on the stadium to open the roof &amp; explore seats
                </div>
              </div>
            </button>
          ) : (
            (() => {
              const previewAvail = getSectionAvailability(previewSection, currentMatchHeldSeatIds);
              return (
                <>
                  <div className="flex items-center gap-3.5 text-left">
                    <div className="font-display text-3xl font-bold leading-[0.88] tabular-nums text-white sm:text-[40px]">
                      {previewSection.id}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.06em] text-white">
                        <span>{previewSection.zoneLabel}</span>
                        {viewMode === 'overview' && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9.5px] font-semibold tracking-[0.03em] ${previewAvail.badgeClass}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${previewAvail.dotClass}`} />
                            {previewAvail.label}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] tabular-nums text-white/78">
                        {viewMode === 'section' && bookingMode === 'group' && currentMatchCartItems.length > 0
                          ? `${currentMatchCartItems.length} ${
                              currentMatchCartItems.length === 1 ? 'seat' : 'seats'
                            } selected · $${currentMatchCartTotal} total`
                          : `${previewAvail.remainingCount} seats from $${getMatchTicketPrice(
                              previewSection.price,
                              selectedMatch
                            )}. ${previewSection.description}`}
                      </div>
                    </div>
                  </div>

                  {viewMode === 'overview' && (
                    <div className="ios-glass-track hidden items-center gap-2.5 rounded-full px-3 py-1 text-[10px] font-medium text-white/85 lg:flex">
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 rounded-full bg-[#19d68c]" />
                        Available
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 rounded-full bg-[#f2b705]" />
                        Filling
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 rounded-full bg-[#ef4444]" />
                        Few left
                      </span>
                    </div>
                  )}

                  {viewMode === 'section' && (
                    <div className="flex flex-wrap items-center gap-2">
                      {bookingMode === 'group' ? (
                        <>
                          <div className="ios-glass-track hidden items-center gap-2.5 rounded-full px-3 py-1 text-[10.5px] font-medium text-white/85 xl:flex">
                            <span className="inline-flex items-center gap-1.5">
                              <span className="h-2.5 w-2.5 rounded-full bg-[#19d68c]" />
                              Open
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <span className="h-2.5 w-2.5 rounded-full bg-[#2689ff]" />
                              Selected
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <span className="h-2.5 w-2.5 rounded-full bg-[#4f5d75]" />
                              Taken
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <span className="h-2.5 w-2.5 rounded-full bg-[#f2b705]" />
                              Yours
                            </span>
                          </div>

                          {currentMatchCartItems.length > 0 ? (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={handleClearCurrentCart}
                                title="Clear selected seats"
                                aria-label="Clear selected seats"
                                className="ios-glass-pill flex h-9 w-9 items-center justify-center rounded-full text-white/85 hover:text-white"
                              >
                                <X className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={handleOpenBlockView}
                                className="ios-glass-pill inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border-sky-300/70 px-4 py-2 text-xs font-semibold tracking-wide text-sky-100 hover:text-white"
                              >
                                <Eye className="h-3.5 w-3.5 text-sky-200" />
                                <span>View Block</span>
                              </button>
                              <button
                                type="button"
                                onClick={handleOpenCartCheckout}
                                className="ios-glass-cta-gold flex items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 font-display text-base font-bold tracking-[0.06em]"
                              >
                                <span>BOOK {currentMatchCartItems.length}</span>
                                <span className="tabular-nums">${currentMatchCartTotal}</span>
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2">
                              <div className="ios-glass-track rounded-full border-sky-300/45 px-3 py-1.5 text-[11px] font-medium text-sky-100">
                                Tap seats to pick for your group (up to {MAX_GROUP_SEATS})
                              </div>
                              <button
                                type="button"
                                onClick={handleOpenBlockView}
                                className="ios-glass-pill inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold text-white"
                              >
                                <Eye className="h-3.5 w-3.5" />
                                <span>View Block</span>
                              </button>
                            </div>
                          )}
                        </>
                      ) : (
                        <>
                          <div className="ios-glass-track flex items-center gap-3 rounded-full px-3 py-1 text-[10.5px] font-medium text-white/85">
                            <span className="inline-flex items-center gap-1.5">
                              <span className="h-2.5 w-2.5 rounded-full bg-[#19d68c]" />
                              Open
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <span className="h-2.5 w-2.5 rounded-full bg-[#4f5d75]" />
                              Taken
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <span className="h-2.5 w-2.5 rounded-full bg-[#f2b705]" />
                              Yours
                            </span>
                          </div>
                          <div className="ios-glass-track hidden rounded-full border-[#19d68c]/45 px-3 py-1 text-[11px] font-medium text-[#7cf5be] sm:block">
                            Drag to browse rows · Tap green seat
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </>
              );
            })()
          )}
        </div>
      </footer>

      {/* Slide-out Featured My Ticket Wallet, Section Directory & Profile Controls Drawer */}
      <SectionDrawer
        open={drawerOpen}
        initialTab={drawerTab}
        selectedMatch={selectedMatch}
        onClose={() => setDrawerOpen(false)}
        onOpenMatchPicker={() => setMatchPickerOpen(true)}
        activeSectionId={activeSectionId}
        bookedKeys={bookedKeys}
        onSelectSection={handleSelectSection}
        onJumpToSeat={handleJumpToBookedSeat}
        onViewTicket={handleViewTicket}
        onReleaseTicket={handleReleaseByKey}
        timeOfDay={timeOfDay}
        onChangeTimeOfDay={setTimeOfDay}
        glassTheme={glassTheme}
        onChangeGlassTheme={setGlassTheme}
        weatherMode={weatherMode}
        onChangeWeatherMode={handleSelectWeatherMode}
        autoWeatherCycle={autoWeatherCycle}
        onToggleAutoWeather={handleToggleAutoWeather}
        isAnthemPlaying={isAnthemPlaying}
        onToggleAnthem={handleToggleAnthem}
        roofOpen={roofOpen}
        onToggleRoof={handleToggleRoof}
        sprinklersOn={sprinklersOn}
        onToggleSprinklers={handleToggleSprinklers}
        mowersOn={mowersOn}
        onToggleMowers={handleToggleMowers}
        userProfile={userProfile}
        onUpdateUserProfile={setUserProfile}
        pendingCartCount={currentMatchCartItems.length}
        pendingCartTotal={currentMatchCartTotal}
        onOpenCartCheckout={handleOpenCartCheckout}
        onClearCart={handleClearCurrentCart}
      />

      {/* Upcoming Matches Fixture Picker Modal */}
      <MatchPickerModal
        open={matchPickerOpen}
        selectedMatchId={selectedMatchId}
        ticketCountByMatch={ticketCountByMatch}
        onSelectMatch={(matchId) => {
          setSelectedMatchId(matchId);
        }}
        onClose={() => setMatchPickerOpen(false)}
      />

      {/* Glassmorphic Digital Ticket & QR Confirmation Modal (Single & Group Bookings) */}
      <TicketModal
        open={ticketModalOpen}
        match={modalMatch}
        items={modalItems}
        initialIndex={modalSession?.initialIndex ?? 0}
        alreadyBooked={modalSession?.alreadyBooked ?? false}
        onClose={() => setModalSession(null)}
        onConfirmBookings={handleConfirmBookings}
        onReleaseBooking={handleReleaseMatchSeat}
        onRemovePendingSeat={handleRemovePendingModalSeat}
      />
    </div>
  );
}
