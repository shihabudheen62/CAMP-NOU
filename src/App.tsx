import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Calendar, Check, ChevronDown, Crown, Droplets, Menu, Moon, Pause, Play, Sun, Ticket } from 'lucide-react';
import { ARENA_SECTIONS, TIER_CONFIGS, ViewMode, getSectionById } from './arena/arenaData';
import { ArenaViewport, HoverAnchor } from './arena/ArenaViewport';
import { TimeOfDayMode } from './arena/buildArena';
import {
  DEFAULT_MATCH_ID,
  getMatchById,
  getMatchTicketPrice,
  makeBookingKey,
  parseBookingKey,
} from './arena/matches';
import { DrawerTab, SectionDrawer } from './components/SectionDrawer';
import { TicketModal } from './components/TicketModal';
import { MatchPickerModal } from './components/MatchPickerModal';
import { CampNouLockup } from './components/ClubLogos';

const STORAGE_KEY = 'camp_nou_held_seats_v1';

export default function App() {
  const [viewMode, setViewMode] = useState<ViewMode>('overview');
  const [selectedMatchId, setSelectedMatchId] = useState<string>(DEFAULT_MATCH_ID);
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null);
  const [activeSeatId, setActiveSeatId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('tickets');
  const [matchPickerOpen, setMatchPickerOpen] = useState(false);
  const [ticketModalOpen, setTicketModalOpen] = useState(false);
  const [hoverAnchor, setHoverAnchor] = useState<HoverAnchor | null>(null);
  const [roofOpen, setRoofOpen] = useState(false);
  const [sprinklersOn, setSprinklersOn] = useState(true);
  const [mowersOn, setMowersOn] = useState(true);
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDayMode>('night');
  const [isAnthemPlaying, setIsAnthemPlaying] = useState(false);
  const [resetToken, setResetToken] = useState(0);

  const anthemAudioRef = useRef<HTMLAudioElement | null>(null);
  const anthemUserPausedRef = useRef(false);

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

  const handleSelectSection = useCallback((sectionId: string) => {
    setRoofOpen(true);
    setActiveSectionId(sectionId);
    setActiveSeatId(null);
    setViewMode('section');
    setHoverAnchor(null);
  }, []);

  const handleSelectSeat = useCallback((sectionId: string, seatId: string) => {
    setRoofOpen(true);
    setActiveSectionId(sectionId);
    setActiveSeatId(seatId);
    setViewMode('seat');
    setHoverAnchor(null);
  }, []);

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
    if (viewMode === 'seat') {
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

  const handleOpenBookingModal = useCallback(() => {
    if (!activeSeat) return;
    setTicketModalOpen(true);
  }, [activeSeat]);

  const handleViewTicket = useCallback((matchId: string, sectionId: string, seatId: string) => {
    setRoofOpen(true);
    setSelectedMatchId(matchId);
    setActiveSectionId(sectionId);
    setActiveSeatId(seatId);
    setViewMode('seat');
    setHoverAnchor(null);
    setTicketModalOpen(true);
  }, []);

  const handleConfirmBooking = useCallback((matchId: string, seatId: string) => {
    const key = makeBookingKey(matchId, seatId);
    setBookedKeys((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
  }, []);

  const handleReleaseMatchSeat = useCallback((matchId: string, seatId: string) => {
    const key = makeBookingKey(matchId, seatId);
    setBookedKeys((prev) => {
      const next = new Set(prev);
      next.delete(key);
      return next;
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
        matchTime={selectedMatch.time}
        timeOfDay={timeOfDay}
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

      {/* Top Navigation Header — Unified sleek glass navbar on mobile, floating pills on desktop */}
      <header className="fixed inset-x-0 top-0 z-20 sm:pointer-events-none sm:px-7 sm:pt-5">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 border-b border-white/14 bg-[#0a1428]/92 px-3 py-2.5 shadow-[0_8px_28px_rgba(0,0,0,0.4)] sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none">
          {/* Left: Section list / Back */}
          <div className="pointer-events-auto flex items-center justify-start">
            <button
              type="button"
              onClick={handleBack}
              aria-label={viewMode === 'overview' ? 'Section list' : 'Back'}
              className="flex h-9 items-center gap-2 whitespace-nowrap rounded-full border border-white/18 bg-white/[0.08] px-3 text-xs font-medium tracking-wide text-[#eef3fb] transition-all hover:border-white/35 hover:bg-white/16 hover:text-[#f2b705] sm:h-auto sm:border-white/20 sm:bg-[#0b1528]/88 sm:px-4 sm:py-2 sm:shadow-[0_8px_28px_rgba(0,0,0,0.42)]"
            >
              {viewMode === 'overview' ? (
                <>
                  <Menu className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" />
                  <span className="hidden sm:inline">Section list</span>
                  {bookedKeys.size > 0 && (
                    <span className="hidden rounded-full bg-[#f2b705]/20 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[#f2b705] sm:inline">
                      {bookedKeys.size}
                    </span>
                  )}
                </>
              ) : viewMode === 'section' ? (
                <>
                  <ArrowLeft className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" />
                  <span className="hidden sm:inline">All sections</span>
                </>
              ) : (
                <>
                  <ArrowLeft className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" />
                  <span className="hidden sm:inline">Section {activeSectionId}</span>
                </>
              )}
            </button>
          </div>

          {/* Center: Strictly Centered Camp Nou Logo */}
          <button
            type="button"
            onClick={handleTitleClick}
            className="pointer-events-auto flex items-center justify-center rounded-full px-1 py-0.5 transition-all hover:opacity-90 sm:border sm:border-white/16 sm:bg-[#0b1528]/86 sm:px-5 sm:py-2 sm:shadow-[0_8px_28px_rgba(0,0,0,0.42)] sm:hover:border-white/30 sm:hover:bg-[#0b1528]/95"
          >
            <CampNouLockup />
          </button>

          {/* Right: Stadium Anthem Play/Pause + Day/Night switcher + Ticket Wallet / Match Selector */}
          <div className="pointer-events-auto flex items-center justify-end gap-2">
            {/* Barça Stadium Anthem Play / Pause Toggle */}
            <button
              type="button"
              data-anthem-toggle="true"
              onClick={handleToggleAnthem}
              aria-label={isAnthemPlaying ? 'Pause Barça stadium anthem' : 'Play Barça stadium anthem'}
              title={isAnthemPlaying ? 'Pause Cant del Barça' : 'Play Cant del Barça'}
              className={`flex h-9 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium shadow-[0_8px_24px_rgba(0,0,0,0.36)] transition-all sm:h-10 sm:px-3.5 ${
                isAnthemPlaying
                  ? 'border-[#f2b705]/65 bg-[#12203b]/92 text-[#f8d24e] hover:border-[#f2b705] hover:bg-[#172a4d]'
                  : 'border-white/20 bg-[#0b1528]/88 text-[#eef3fb] hover:border-[#f2b705]/60 hover:bg-[#101f3a]/95'
              }`}
            >
              {isAnthemPlaying ? (
                <>
                  <Pause className="h-3.5 w-3.5 fill-current text-[#f2b705]" />
                  <span className="hidden sm:inline">Anthem</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current text-[#dce8f8]" />
                  <span className="hidden sm:inline">Anthem</span>
                </>
              )}
            </button>

            {/* Day / Night Mode Switch */}
            <button
              type="button"
              onClick={() => setTimeOfDay((m) => (m === 'night' ? 'day' : 'night'))}
              aria-label={timeOfDay === 'night' ? 'Switch to morning daylight mode' : 'Switch to night match mode'}
              title={timeOfDay === 'night' ? 'Switch to Day Mode' : 'Switch to Night Mode'}
              className="flex h-9 items-center gap-1.5 rounded-full border border-white/20 bg-[#0b1528]/88 px-2.5 text-xs font-medium text-[#eef3fb] shadow-[0_8px_24px_rgba(0,0,0,0.36)] transition-all hover:border-[#f2b705]/60 hover:bg-[#101f3a]/95 sm:h-10 sm:px-3.5"
            >
              {timeOfDay === 'day' ? (
                <>
                  <Sun className="h-4 w-4 text-[#f8c948]" />
                  <span className="hidden sm:inline">Day</span>
                </>
              ) : (
                <>
                  <Moon className="h-4 w-4 text-[#9ec5ff]" />
                  <span className="hidden sm:inline">Night</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setDrawerTab('tickets');
                setDrawerOpen(true);
              }}
              aria-label="My tickets"
              className={`relative flex h-9 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold transition-all sm:hidden ${
                bookedKeys.size > 0
                  ? 'border-[#f2b705]/60 bg-[#f2b705]/18 text-[#f2b705]'
                  : 'border-white/18 bg-white/[0.07] text-[#eef3fb]'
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
              className="hidden items-center gap-3 rounded-full border border-white/18 bg-[#0b1528]/88 px-4 py-2 text-right shadow-[0_8px_24px_rgba(0,0,0,0.38)] transition-all hover:border-[#f2b705]/55 hover:bg-[#101f3a]/95 sm:flex"
            >
              <div>
                <div className="whitespace-nowrap text-xs font-semibold text-[#eef3fb]">
                  FC Barcelona <span className="mx-1 text-[#8da3c4]">v</span> {selectedMatch.opponent}
                </div>
                <div className="mt-0.5 whitespace-nowrap text-[10.5px] tabular-nums text-[#b4c4dc]">
                  {selectedMatch.dateLabel}, {selectedMatch.time} · {selectedMatch.competition}
                </div>
              </div>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/16 bg-white/8 text-[#f2b705]">
                <ChevronDown className="h-3.5 w-3.5" />
              </span>
            </button>
          </div>
        </div>

        {/* Sleek Mobile Match Date Selector Pill right beneath the navbar */}
        {viewMode === 'overview' && (
          <div className="mt-2.5 flex justify-center px-3 sm:hidden">
            <button
              type="button"
              onClick={() => setMatchPickerOpen(true)}
              className="pointer-events-auto inline-flex max-w-full items-center gap-2 rounded-full border border-white/18 bg-[#0b1528]/90 px-3.5 py-1.5 text-[11px] font-medium text-[#eef3fb] shadow-lg"
            >
              <Calendar className="h-3.5 w-3.5 shrink-0 text-[#f2b705]" />
              <span className="truncate font-semibold">Barça v {selectedMatch.opponent}</span>
              <span className="text-white/35">·</span>
              <span className="shrink-0 tabular-nums text-[#b9cbe4]">{selectedMatch.shortDate}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#f2b705]" />
            </button>
          </div>
        )}
      </header>

      {/* Floating 3D-Anchored Hover Callout — Overview Mode */}
      {viewMode === 'overview' && hoverAnchor?.section && !ticketModalOpen && !matchPickerOpen && (
        <div
          style={{
            transform: `translate(${Math.round(hoverAnchor.x)}px, ${Math.round(hoverAnchor.y)}px) translate(-50%, -115%)`,
          }}
          className="pointer-events-none fixed left-0 top-0 z-20 will-change-transform"
        >
          <div className="min-w-[192px] rounded-2xl border border-[#f2b705]/45 bg-[#0b1528]/92 px-4 py-2.5 text-center shadow-[0_14px_36px_rgba(0,0,0,0.55)]">
            <div className="font-display text-3xl font-bold leading-none tabular-nums text-[#f8fafc]">
              {hoverAnchor.section.id}
            </div>
            <div className="mt-1 text-[10px] font-medium tracking-[0.08em] text-[#d5e0f0]">
              {hoverAnchor.section.zoneLabel}
            </div>
            <div className="mt-0.5 text-[11px] tabular-nums text-[#f2b705]">
              {hoverAnchor.section.availableCount} seats from ${getMatchTicketPrice(hoverAnchor.section.price, selectedMatch)}
            </div>
          </div>
        </div>
      )}

      {/* Floating 3D-Anchored Hover Callout — Section Mode */}
      {viewMode === 'section' && hoverAnchor?.seat && hoverAnchor.section && !ticketModalOpen && !matchPickerOpen && (
        <div
          style={{
            transform: `translate(${Math.round(hoverAnchor.x)}px, ${Math.round(hoverAnchor.y)}px) translate(-50%, -120%)`,
          }}
          className="pointer-events-none fixed left-0 top-0 z-20 will-change-transform"
        >
          <div className="min-w-[122px] rounded-2xl border border-white/25 bg-[#0b1528]/92 px-3.5 py-2 text-center shadow-[0_14px_34px_rgba(0,0,0,0.52)]">
            <div className="text-[10px] font-medium tracking-[0.08em] tabular-nums text-[#d2deee]">
              ROW {hoverAnchor.seat.row}, SEAT {hoverAnchor.seat.seat}
            </div>
            <div className="mt-0.5 font-display text-xl font-bold leading-tight tabular-nums text-[#f8fafc]">
              {currentMatchHeldSeatIds.has(hoverAnchor.seat.id)
                ? 'BOOKED'
                : hoverAnchor.seat.status === 'available'
                ? `$${getMatchTicketPrice(hoverAnchor.seat.price, selectedMatch)}`
                : 'TAKEN'}
            </div>
          </div>
        </div>
      )}

      {/* Bottom Contextual Readout & Booking Bar */}
      <footer className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-end justify-end gap-3 px-4 pb-4 sm:flex-row sm:items-end sm:justify-between sm:px-7 sm:pb-6">
        <div className="pointer-events-auto hidden items-center gap-2.5 sm:flex">
          <button
            type="button"
            onClick={() => {
              setDrawerTab('tickets');
              setDrawerOpen(true);
            }}
            className={`flex items-center gap-2.5 whitespace-nowrap rounded-full px-5 py-2.5 text-xs font-semibold tracking-wide shadow-[0_12px_32px_rgba(0,0,0,0.5)] transition-all ${
              bookedKeys.size > 0
                ? 'border border-[#f2b705]/65 bg-[#1b2238]/92 text-white hover:bg-[#f2b705] hover:text-[#09111f]'
                : 'border border-white/22 bg-[#0b1528]/88 text-[#e6edf7] hover:border-[#f2b705]/55 hover:bg-[#132240]/95 hover:text-[#f2b705]'
            }`}
          >
            <Ticket className={`h-4 w-4 ${bookedKeys.size > 0 ? 'text-[#f2b705]' : ''}`} />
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
            className={`flex items-center gap-2 whitespace-nowrap rounded-full border px-4 py-2.5 text-xs font-semibold tracking-wide shadow-[0_12px_32px_rgba(0,0,0,0.5)] transition-all ${
              activeSection?.tier === 'vip'
                ? 'border-[#f2b705] bg-[#f2b705] text-[#09111f]'
                : 'border-[#f2b705]/55 bg-[#121e36]/92 text-[#f6cf59] hover:border-[#f2b705] hover:bg-[#f2b705] hover:text-[#09111f]'
            }`}
          >
            <Crown className="h-3.5 w-3.5" />
            <span>VIP Lounge</span>
          </button>

          {/* Interactive Pre-Match Pitch Irrigation Sprinklers Toggle */}
          <button
            type="button"
            onClick={() => {
              setRoofOpen(true);
              setSprinklersOn((v) => !v);
            }}
            aria-pressed={sprinklersOn}
            title={sprinklersOn ? 'Turn off pitch sprinklers' : 'Turn on pitch sprinklers'}
            className={`flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-2.5 text-xs font-semibold tracking-wide shadow-[0_12px_32px_rgba(0,0,0,0.48)] transition-all ${
              sprinklersOn
                ? 'border-sky-400/65 bg-sky-950/90 text-sky-200 hover:border-sky-300 hover:bg-sky-900/95'
                : 'border-white/18 bg-[#0b1528]/88 text-[#a9bbd6] hover:border-sky-400/50 hover:text-sky-200'
            }`}
          >
            <Droplets className={`h-3.5 w-3.5 ${sprinklersOn ? 'text-sky-300' : ''}`} />
            <span>Sprinklers</span>
          </button>

          {/* Interactive Groundskeeping Turf Mowers Toggle */}
          <button
            type="button"
            onClick={() => {
              setRoofOpen(true);
              setMowersOn((v) => !v);
            }}
            aria-pressed={mowersOn}
            title={mowersOn ? 'Park turf mowers' : 'Run turf mowers on pitch'}
            className={`flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-2.5 text-xs font-semibold tracking-wide shadow-[0_12px_32px_rgba(0,0,0,0.48)] transition-all ${
              mowersOn
                ? 'border-emerald-400/65 bg-emerald-950/90 text-emerald-200 hover:border-emerald-300 hover:bg-emerald-900/95'
                : 'border-white/18 bg-[#0b1528]/88 text-[#a9bbd6] hover:border-emerald-400/50 hover:text-emerald-200'
            }`}
          >
            <svg
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={`h-3.5 w-3.5 ${mowersOn ? 'text-emerald-300' : ''}`}
              aria-hidden="true"
            >
              <path d="M3 13h10.5l2.5 2H3v-2Z" />
              <path d="M6 13V9.5h4.5L13 13" />
              <path d="M6 9.5 4 5.5H2.5" />
              <circle cx="5.5" cy="15.5" r="2" />
              <circle cx="14.5" cy="15.5" r="2" />
            </svg>
            <span>Mowers</span>
          </button>
        </div>

        {/* Compact Mobile Pitch Prep Toggles (visible on mobile when roof is open) */}
        {roofOpen && (
          <div className="pointer-events-auto flex items-center gap-2 sm:hidden">
            <button
              type="button"
              onClick={() => setSprinklersOn((v) => !v)}
              aria-pressed={sprinklersOn}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold shadow-lg transition-all ${
                sprinklersOn
                  ? 'border-sky-400/65 bg-sky-950/92 text-sky-200'
                  : 'border-white/18 bg-[#0b1528]/90 text-[#a9bbd6]'
              }`}
            >
              <Droplets className="h-3.5 w-3.5" />
              <span>Sprinklers</span>
            </button>
            <button
              type="button"
              onClick={() => setMowersOn((v) => !v)}
              aria-pressed={mowersOn}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold shadow-lg transition-all ${
                mowersOn
                  ? 'border-emerald-400/65 bg-emerald-950/92 text-emerald-200'
                  : 'border-white/18 bg-[#0b1528]/90 text-[#a9bbd6]'
              }`}
            >
              <svg
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-3.5 w-3.5"
                aria-hidden="true"
              >
                <path d="M3 13h10.5l2.5 2H3v-2Z" />
                <path d="M6 13V9.5h4.5L13 13" />
                <path d="M6 9.5 4 5.5H2.5" />
                <circle cx="5.5" cy="15.5" r="2" />
                <circle cx="14.5" cy="15.5" r="2" />
              </svg>
              <span>Mowers</span>
            </button>
          </div>
        )}

        <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-3 rounded-2xl border border-white/16 bg-[#0b1528]/90 px-4 py-2.5 shadow-[0_14px_40px_rgba(0,0,0,0.5)] sm:gap-5 sm:px-5 sm:py-3">
          {viewMode === 'seat' && activeSection && activeSeat ? (
            <>
              <div className="flex items-center gap-3 text-left">
                <div className="font-display text-3xl font-bold leading-[0.88] tabular-nums text-[#f8fafc] sm:text-[40px]">
                  {activeSection.id}
                </div>
                <div>
                  <div className="text-xs font-semibold tracking-[0.06em] tabular-nums text-[#f0f4fa]">
                    ROW {activeSeat.row}, SEAT {activeSeat.seat}
                  </div>
                  <div className="text-[11px] text-[#a9bbd6]">
                    {activeSection.name}, {TIER_CONFIGS[activeSection.tier].label}
                  </div>
                </div>
              </div>

              <div className="hidden text-[11px] text-[#a9bbd6] md:block">
                Drag to look around
              </div>

              <button
                type="button"
                onClick={handleOpenBookingModal}
                className={`flex items-center gap-2 whitespace-nowrap rounded-full px-5 py-2.5 font-display text-base font-bold tracking-[0.06em] shadow-lg transition-all ${
                  isSeatHeld
                    ? 'border border-emerald-400/55 bg-emerald-950/90 text-emerald-200 hover:bg-emerald-800/90 hover:text-white'
                    : 'bg-[#f2b705] text-[#09111f] hover:bg-[#ffca2c]'
                }`}
              >
                {isSeatHeld ? (
                  <>
                    <Check className="h-4 w-4" />
                    <span>VIEW TICKET</span>
                    <span className="tabular-nums opacity-85">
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
          ) : viewMode === 'overview' && !roofOpen ? (
            <button
              type="button"
              onClick={handleOpenRoof}
              className="flex items-center gap-3.5 text-left"
            >
              <div className="font-display text-2xl font-bold leading-none tracking-[0.04em] text-[#f2b705] sm:text-3xl">
                CAMP NOU
              </div>
              <div>
                <div className="text-xs font-semibold tracking-[0.06em] text-[#f0f4fa]">
                  RETRACTABLE ARENA CANOPY
                </div>
                <div className="text-[11px] text-[#a9bbd6]">
                  Tap anywhere on the stadium to open the roof &amp; explore seats
                </div>
              </div>
            </button>
          ) : (
            <>
              <div className="flex items-center gap-3.5 text-left">
                <div className="font-display text-3xl font-bold leading-[0.88] tabular-nums text-[#f8fafc] sm:text-[40px]">
                  {previewSection.id}
                </div>
                <div>
                  <div className="text-xs font-semibold tracking-[0.06em] text-[#f0f4fa]">
                    {previewSection.zoneLabel}
                  </div>
                  <div className="text-[11px] tabular-nums text-[#a9bbd6]">
                    {previewSection.availableCount} seats from ${getMatchTicketPrice(previewSection.price, selectedMatch)}. {previewSection.description}
                  </div>
                </div>
              </div>

              {viewMode === 'section' && (
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="flex items-center gap-3 rounded-full border border-white/14 bg-white/[0.06] px-3 py-1 text-[10.5px] font-medium text-[#d8e3f2]">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#19d68c] shadow-[0_0_8px_rgba(25,214,140,0.85)]" />
                      Open
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#4f5d75]" />
                      Taken
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#f2b705] shadow-[0_0_8px_rgba(242,183,5,0.8)]" />
                      Yours
                    </span>
                  </div>
                  <div className="hidden rounded-full border border-[#19d68c]/35 bg-[#19d68c]/12 px-3 py-1 text-[11px] font-medium text-[#6ef0b7] sm:block">
                    Drag to browse rows · Tap green seat
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </footer>

      {/* Slide-out Featured My Ticket Wallet & Section Directory Drawer */}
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

      {/* Glassmorphic Digital Ticket & QR Confirmation Modal */}
      <TicketModal
        open={ticketModalOpen}
        match={selectedMatch}
        section={activeSection}
        seat={activeSeat}
        alreadyBooked={isSeatHeld}
        onClose={() => setTicketModalOpen(false)}
        onConfirmBooking={handleConfirmBooking}
        onReleaseBooking={handleReleaseMatchSeat}
      />
    </div>
  );
}
