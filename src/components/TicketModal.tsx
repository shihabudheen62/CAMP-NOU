import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Check, ChevronLeft, ChevronRight, QrCode, ScanLine, Ticket, X } from 'lucide-react';
import { ArenaSection, SeatRecord, TIER_CONFIGS, getSectionGateLabel } from '../arena/arenaData';
import { MatchFixture, getMatchTicketPrice } from '../arena/matches';
import { BarcaCrest, SpotifyBadge } from './ClubLogos';

export interface TicketSeatItem {
  section: ArenaSection;
  seat: SeatRecord;
}

interface TicketModalProps {
  open: boolean;
  match: MatchFixture;
  items: TicketSeatItem[];
  initialIndex?: number;
  alreadyBooked: boolean;
  onClose: () => void;
  onConfirmBookings: (matchId: string, seatIds: string[]) => void;
  onReleaseBooking: (matchId: string, seatId: string) => void;
  onRemovePendingSeat?: (seatId: string) => void;
}

type ModalMode = 'checkout' | 'success' | 'handheld';

/** Deterministic vertical barcode pattern derived from a ticket ref string. */
function buildBarcodeBars(seedText: string): number[] {
  let h = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    h ^= seedText.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const bars: number[] = [];
  let y = 0;
  while (y < 180) {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    const thickness = 1.1 + ((h >>> 0) % 4) * 0.85;
    const gap = 1.0 + ((h >>> 4) % 3) * 0.8;
    if (y + thickness <= 180) {
      bars.push(y, thickness);
    }
    y += thickness + gap;
  }
  return bars;
}

export const TicketModal: React.FC<TicketModalProps> = ({
  open,
  match,
  items,
  initialIndex = 0,
  alreadyBooked,
  onClose,
  onConfirmBookings,
  onReleaseBooking,
  onRemovePendingSeat,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [scanState, setScanState] = useState<'idle' | 'scanning' | 'scanned'>('idle');
  const [mode, setMode] = useState<ModalMode>('checkout');
  const [activeIndex, setActiveIndex] = useState<number>(initialIndex);
  const [tilt, setTilt] = useState<{ rx: number; ry: number; sx: number; sy: number }>({
    rx: 0,
    ry: 0,
    sx: 0,
    sy: 0,
  });
  const stageRef = useRef<HTMLDivElement | null>(null);
  const wasOpenRef = useRef(false);
  const lastSessionKeyRef = useRef<string | null>(null);

  const safeIndex = items.length > 0 ? Math.min(Math.max(activeIndex, 0), items.length - 1) : 0;
  const currentItem = items[safeIndex];
  const section = currentItem?.section;
  const seat = currentItem?.seat;
  const seatCount = items.length;
  const isGroupBooking = seatCount > 1;

  const displayPrice = seat ? getMatchTicketPrice(seat.price, match) : 0;
  const totalPrice = useMemo(
    () => items.reduce((sum, item) => sum + getMatchTicketPrice(item.seat.price, match), 0),
    [items, match]
  );

  const ticketRef =
    section && seat
      ? `${match.code}-${section.id}-${String(seat.row).padStart(2, '0')}${String(seat.seat).padStart(2, '0')}`
      : '';

  const gateNumber = section ? getSectionGateLabel(section.id) : '14';
  const isVipSeat = section?.tier === 'vip';
  const barcodeDigits = useMemo(() => {
    if (!section || !seat) return '1402385000';
    return `14${match.code}${section.id}${String(seat.row).padStart(2, '0')}${String(seat.seat).padStart(2, '0')}${gateNumber.replace(/\s+/g, '')}`;
  }, [match.code, section, seat, gateNumber]);

  const barcodeBars = useMemo(() => buildBarcodeBars(barcodeDigits), [barcodeDigits]);

  const sessionKey = useMemo(
    () => `${match.id}__${alreadyBooked ? 'booked' : 'new'}__${items.map((i) => i.seat.id).join(',')}`,
    [match.id, alreadyBooked, items]
  );

  useEffect(() => {
    if (!open || items.length === 0) {
      wasOpenRef.current = false;
      lastSessionKeyRef.current = null;
      return;
    }

    const justOpened = !wasOpenRef.current;
    const sessionChanged = lastSessionKeyRef.current !== sessionKey;
    wasOpenRef.current = true;
    lastSessionKeyRef.current = sessionKey;

    if (justOpened) {
      setMode(alreadyBooked ? 'handheld' : 'checkout');
      setScanState(alreadyBooked ? 'scanned' : 'idle');
      setActiveIndex(Math.min(Math.max(initialIndex, 0), items.length - 1));
      setTilt({ rx: 0, ry: 0, sx: 0, sy: 0 });
    } else if (sessionChanged) {
      setActiveIndex((prev) => Math.min(prev, items.length - 1));
    }
  }, [open, items.length, initialIndex, alreadyBooked, sessionKey]);

  useEffect(() => {
    if (!open || !section || !seat) return;

    const payload = [
      'SPOTIFY CAMP NOU — OFFICIAL MATCH PASS',
      `FC Barcelona v ${match.opponent} · ${match.competition}`,
      `${match.dateLabel}, ${match.time}`,
      `Section ${section.id} (${section.name}, ${TIER_CONFIGS[section.tier].label})`,
      `Row ${seat.row} · Seat ${seat.seat} · Gate ${gateNumber}`,
      `Ref: ${ticketRef}`,
      `Price: $${displayPrice}`,
    ].join('\n');

    let cancelled = false;
    QRCode.toDataURL(payload, {
      width: 320,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#09111f',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });

    return () => {
      cancelled = true;
    };
  }, [open, match, section, seat, gateNumber, ticketRef, displayPrice]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (items.length > 1 && e.key === 'ArrowRight') {
        setActiveIndex((i) => (i + 1) % items.length);
      } else if (items.length > 1 && e.key === 'ArrowLeft') {
        setActiveIndex((i) => (i - 1 + items.length) % items.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, items.length]);

  if (!open || !section || !seat) return null;

  const handleScanQr = () => {
    if (scanState !== 'idle') return;
    setScanState('scanning');
    window.setTimeout(() => {
      setScanState('scanned');
    }, 950);
  };

  const handleConfirm = () => {
    onConfirmBookings(
      match.id,
      items.map((item) => item.seat.id)
    );
    setMode('success');
  };

  const handleRelease = () => {
    const remaining = items.length - 1;
    onReleaseBooking(match.id, seat.id);
    if (remaining <= 0) {
      setMode('checkout');
      setScanState('idle');
      onClose();
    } else {
      setActiveIndex((prev) => Math.max(0, Math.min(prev, remaining - 1)));
    }
  };

  const handleHandheldMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: -ny * 9,
      ry: nx * 12,
      sx: nx * 12,
      sy: ny * 8,
    });
  };

  const handleHandheldLeave = () => {
    setTilt({ rx: 0, ry: 0, sx: 0, sy: 0 });
  };

  /* -------------------------------------------------------------------------- */
  /*  MODE: HAND-HELD VECTOR TICKET POV (over live 3D Camp Nou stadium)         */
  /* -------------------------------------------------------------------------- */
  if (mode === 'handheld') {
    return (
      <div
        ref={stageRef}
        onPointerMove={handleHandheldMove}
        onPointerLeave={handleHandheldLeave}
        className="fixed inset-0 z-50 overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-label="Camp Nou Hand-Held Match Ticket"
      >
        {/* Subtle atmospheric edge scrim keeping live 3D Camp Nou clear */}
        <button
          type="button"
          aria-label="Close ticket view"
          onClick={onClose}
          className="absolute inset-0 cursor-default bg-gradient-to-t from-[#03060d]/52 via-transparent to-[#040812]/32"
        />

        {/* Top-right rounded glass dismiss button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-5 top-5 z-40 flex h-10 w-10 items-center justify-center rounded-full border border-white/25 bg-[#0b1528]/90 text-white shadow-lg transition-colors hover:bg-[#17284a]"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Subtle interactive hint */}
        <div className="pointer-events-none absolute inset-x-0 top-16 z-20 px-4 text-center text-[11px] font-medium tracking-[0.12em] text-white/85 drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] sm:top-20">
          MOVE TO TILT TICKET · LIVE STADIUM VIEW
        </div>

        {/* Full-Height Vector Hand + Wrist + Forearm rising cleanly from bottom edge */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-end justify-center overflow-hidden px-1 sm:px-4"
          style={{
            animation: 'handRise 0.46s cubic-bezier(0.22, 1, 0.36, 1) both',
            perspective: '1200px',
          }}
        >
          <div
            className="pointer-events-auto relative aspect-[864/1152] w-[min(98vw,calc(min(92vh,860px)*0.75))] shrink-0"
            style={{
              transform: `translate3d(${tilt.sx.toFixed(1)}px, ${tilt.sy.toFixed(1)}px, 0) rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg)`,
              transition: 'transform 180ms ease-out',
            }}
          >
            {/* BACK LAYER: Exact user-provided transparent hand cutout (forearm, wrist, palm, index & curled fingers) */}
            <img
              src="/assets/aistudio/image_270c657e.png"
              alt=""
              aria-hidden="true"
              draggable={false}
              className="pointer-events-none absolute inset-0 z-0 h-full w-full select-none object-contain drop-shadow-[0_24px_48px_rgba(0,0,0,0.62)]"
            />

            {/* MIDDLE LAYER: Live Dynamic FC Barcelona Match Ticket aligned pixel-perfectly onto the reference card slot */}
            <div
              className="absolute z-10 overflow-hidden rounded-[6px]"
              style={{
                left: '58.12%',
                top: '36.12%',
                width: '73.15%',
                height: '22.62%',
                transform: 'translate(-50%, -50%) rotate(-2.96deg)',
                background:
                  'linear-gradient(128deg, #d7dce9 0%, #eaedf5 34%, #cfd7e8 68%, #dde2ee 100%)',
              }}
            >
              {/* Subtle guilloché security wave + matte paper sheen */}
              <div
                className="pointer-events-none absolute inset-0 opacity-25"
                style={{
                  backgroundImage:
                    'repeating-linear-gradient(112deg, rgba(16,42,102,0.12) 0px, rgba(16,42,102,0.12) 1px, transparent 1px, transparent 6px)',
                }}
              />

              {/* Holographic light reflection synced to mouse tilt */}
              <div
                className="pointer-events-none absolute inset-0 opacity-35 mix-blend-soft-light"
                style={{
                  background: `radial-gradient(circle at ${(50 + tilt.ry * 2.8).toFixed(0)}% ${(45 - tilt.rx * 3).toFixed(0)}%, rgba(255,255,255,0.95) 0%, rgba(160,200,255,0.28) 38%, transparent 72%)`,
                }}
              />

              {/* Ticket Grid: Left Vertical Barcode Stub + Main Body */}
              <div className="relative flex h-full w-full">
                {/* Left Barcode Stub */}
                <div className="relative flex h-full w-[15%] shrink-0 flex-col items-center justify-center border-r border-[#8997b3]/45 bg-[#eef1f8]/94 px-0.5 py-1.5 sm:px-1 sm:py-2">
                  <div className="flex h-[82%] w-full items-center justify-center gap-0.5">
                    <span
                      className="text-[5px] font-medium tracking-[0.12em] text-[#354058] sm:text-[7px]"
                      style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
                    >
                      {barcodeDigits}
                    </span>
                    <svg
                      viewBox="0 0 40 180"
                      preserveAspectRatio="none"
                      className="h-full w-[62%]"
                      aria-hidden="true"
                    >
                      {Array.from({ length: Math.floor(barcodeBars.length / 2) }, (_, idx) => (
                        <rect
                          key={idx}
                          x="0"
                          y={barcodeBars[idx * 2]}
                          width="40"
                          height={barcodeBars[idx * 2 + 1]}
                          fill="#121826"
                        />
                      ))}
                    </svg>
                  </div>
                </div>

                {/* Right Ticket Main Field */}
                <div className="relative flex h-full min-w-0 flex-1 flex-col">
                  {/* Top Deep Garnet / Navy Header Strip with Authentic Barça & Spotify Logos */}
                  <div
                    className="flex h-[24%] items-center justify-between px-2 sm:px-3.5"
                    style={{
                      background:
                        'linear-gradient(96deg, #1b2243 0%, #2a1834 38%, #5e1326 78%, #7b142c 100%)',
                    }}
                  >
                    <div className="flex items-center gap-1 sm:gap-1.5">
                      <BarcaCrest className="h-3.5 w-3.5 shrink-0 sm:h-5 sm:w-5" />
                      <div className="leading-none">
                        <div className="text-[6px] font-bold tracking-[0.06em] text-white sm:text-[9px]">
                          FCBARCELONA
                        </div>
                        <div className="text-[4.5px] italic text-white/75 sm:text-[6.5px]">
                          més que un club
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 text-right sm:gap-1.5">
                      <SpotifyBadge className="h-3 w-3 shrink-0 sm:h-4 sm:w-4" color="#f2c41a" waveColor="#321121" />
                      <span className="font-display text-[8px] font-bold tracking-[0.08em] text-white sm:text-[12px]">
                        CAMP NOU <span className="font-normal text-white/80">2027</span>
                      </span>
                    </div>
                  </div>

                  {/* Center Printed Security Paper Body */}
                  <div className="relative flex flex-1 items-center justify-between gap-1.5 px-2 py-1 text-[#11192e] sm:gap-2 sm:px-3.5 sm:py-1.5">
                    <div className="flex min-w-0 flex-1 flex-col justify-between self-stretch py-0.5">
                      <div>
                        <div className="inline-block rounded-sm bg-[#101627] px-1.5 py-[1px] text-[5px] font-bold uppercase tracking-[0.12em] text-white sm:text-[7px]">
                          {match.competition} · {isVipSeat ? 'VIP HOSPITALITY PASS' : 'MATCH PASS'}
                        </div>
                        <div className="mt-0.5 truncate font-display text-[11px] font-extrabold uppercase leading-none tracking-[0.02em] text-[#0c1426] sm:text-[17px]">
                          FC BARCELONA v {match.opponent}
                        </div>
                        <div className="mt-0.5 truncate text-[5.5px] font-medium tabular-nums text-[#314162] sm:text-[8px]">
                          {match.shortDate} · {match.time} · {section.name}
                        </div>
                      </div>

                      {/* Seat Coordinates Row */}
                      <div className="mt-0.5 grid max-w-[94%] grid-cols-5 gap-1 border-t border-[#7f90b3]/45 pt-0.5 text-left">
                        <div>
                          <div className="text-[4.5px] font-semibold tracking-[0.06em] text-[#4c5e82] sm:text-[6px]">
                            SEC
                          </div>
                          <div className="font-display text-[9px] font-bold leading-none tabular-nums text-[#0b1325] sm:text-[13px]">
                            {section.id}
                          </div>
                        </div>
                        <div>
                          <div className="text-[4.5px] font-semibold tracking-[0.06em] text-[#4c5e82] sm:text-[6px]">
                            ROW
                          </div>
                          <div className="font-display text-[9px] font-bold leading-none tabular-nums text-[#0b1325] sm:text-[13px]">
                            {seat.row}
                          </div>
                        </div>
                        <div>
                          <div className="text-[4.5px] font-semibold tracking-[0.06em] text-[#4c5e82] sm:text-[6px]">
                            SEAT
                          </div>
                          <div className="font-display text-[9px] font-bold leading-none tabular-nums text-[#0b1325] sm:text-[13px]">
                            {seat.seat}
                          </div>
                        </div>
                        <div>
                          <div className="text-[4.5px] font-semibold tracking-[0.06em] text-[#4c5e82] sm:text-[6px]">
                            GATE
                          </div>
                          <div className="font-display text-[9px] font-bold leading-none tabular-nums text-[#8e1532] sm:text-[13px]">
                            {gateNumber}
                          </div>
                        </div>
                        <div>
                          <div className="text-[4.5px] font-semibold tracking-[0.06em] text-[#4c5e82] sm:text-[6px]">
                            PRICE
                          </div>
                          <div className="font-display text-[9px] font-bold leading-none tabular-nums text-[#0b1325] sm:text-[13px]">
                            ${displayPrice}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Vertical "CAMP NOU" security label */}
                    <div
                      className="hidden select-none font-display text-[9px] font-bold tracking-[0.14em] text-[#172340] sm:block"
                      style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
                    >
                      CAMP NOU
                    </div>

                    {/* Real Scannable QR Code */}
                    <div className="shrink-0 rounded-[2px] border border-[#1a2947]/20 bg-white p-0.5 shadow-sm sm:p-1">
                      {qrDataUrl ? (
                        <img
                          src={qrDataUrl}
                          alt={`QR code for ticket ${ticketRef}`}
                          className="h-8 w-8 object-contain sm:h-[52px] sm:w-[52px]"
                        />
                      ) : (
                        <div className="flex h-8 w-8 items-center justify-center sm:h-[52px] sm:w-[52px]">
                          <QrCode className="h-5 w-5 text-[#0c1426]/40" />
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Bottom Navy-to-Garnet Footer Bar */}
                  <div
                    className="relative flex h-[16%] items-center justify-between px-2 text-[5px] font-semibold tracking-[0.1em] text-white/90 sm:px-3.5 sm:text-[7px]"
                    style={{
                      background:
                        'linear-gradient(96deg, #0d1633 0%, #152b63 44%, #6a132a 86%, #891632 100%)',
                    }}
                  >
                    <div className="flex items-center gap-1.5 sm:gap-2.5">
                      <span className="text-[#f2c41a]">SPOTIFY</span>
                      <span className="hidden opacity-50 sm:inline">•</span>
                      <span className="tabular-nums">{ticketRef}</span>
                      <span className="hidden opacity-50 sm:inline">•</span>
                      <span className="hidden sm:inline">ADMIT ONE</span>
                    </div>
                    <span className="pr-6 font-bold text-emerald-300 sm:pr-8">CONFIRMED</span>
                  </div>

                  {/* Circular Red Corner Control Stamp */}
                  <div className="pointer-events-none absolute -bottom-2.5 -right-2.5 flex h-8 w-8 items-center justify-center rounded-full border border-white/80 bg-[#9b1630] shadow-md sm:-bottom-3 sm:-right-3 sm:h-10 sm:w-10">
                    <span
                      className="text-[4.5px] font-bold tracking-[0.08em] text-white sm:text-[5.5px]"
                      style={{ transform: 'translate(-3px, -3px) rotate(-42deg)' }}
                    >
                      CONTROL
                    </span>
                  </div>
                </div>
              </div>

              {/* Subtle soft contact shadow cast by the real thumb onto the ticket paper */}
              <div
                className="pointer-events-none absolute bottom-0 left-[6%] h-[58%] w-[26%] opacity-35 mix-blend-multiply"
                style={{
                  background:
                    'radial-gradient(ellipse at 52% 92%, rgba(28,14,10,0.88) 0%, rgba(36,18,12,0.28) 52%, transparent 78%)',
                }}
              />
            </div>

            {/* FRONT LAYER: Exact pixel-aligned real thumb cutout from the reference image resting OVER the live ticket */}
            <img
              src="/assets/hand-thumb-front.png"
              alt=""
              aria-hidden="true"
              draggable={false}
              className="pointer-events-none absolute inset-0 z-20 h-full w-full select-none object-contain"
            />
          </div>
        </div>

        {/* Multi-Pass Switcher Bar (bottom-left) when viewing multiple passes */}
        {isGroupBooking && (
          <div className="absolute bottom-6 left-5 z-40 flex items-center gap-1.5 rounded-full border border-white/22 bg-[#0b1528]/92 p-1.5 text-xs text-white shadow-xl sm:left-7">
            <button
              type="button"
              onClick={() => setActiveIndex((i) => (i - 1 + seatCount) % seatCount)}
              aria-label="Previous pass"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/14 bg-white/8 text-[#e2ebf7] transition-colors hover:bg-white/18 hover:text-white"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="px-2.5 text-center leading-tight">
              <div className="font-display text-sm font-bold tracking-[0.06em] tabular-nums text-[#f2b705]">
                PASS {safeIndex + 1} OF {seatCount}
              </div>
              <div className="text-[10px] font-medium tabular-nums text-[#b9cbe4]">
                Sec {section.id} · R{seat.row} · S{seat.seat}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveIndex((i) => (i + 1) % seatCount)}
              aria-label="Next pass"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/14 bg-white/8 text-[#e2ebf7] transition-colors hover:bg-white/18 hover:text-white"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Clean Rounded Glass Action Bar bottom-right so the hand stays completely unobstructed */}
        <div className="absolute bottom-6 right-5 z-40 flex items-center gap-3 sm:right-7">
          <button
            type="button"
            onClick={handleRelease}
            className="rounded-full border border-white/22 bg-[#0b1528]/90 px-4 py-2.5 text-xs font-medium text-[#d8e3f2] shadow-lg transition-colors hover:bg-[#17284a] hover:text-white sm:px-5"
          >
            {isGroupBooking ? 'Release this seat' : 'Release seat'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-[#f2b705] px-5 py-2.5 font-display text-base font-bold tracking-[0.06em] text-[#09111f] shadow-lg transition-colors hover:bg-[#ffcb2c] sm:px-6 sm:text-lg"
          >
            BACK TO STADIUM
          </button>
        </div>
      </div>
    );
  }

  /* -------------------------------------------------------------------------- */
  /*  MODE: GLASSMORPHIC FC BARCELONA PASS CARD MODAL (checkout / success)      */
  /* -------------------------------------------------------------------------- */
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Camp Nou Digital Ticket"
    >
      {/* Glassmorphic Frosted Backdrop over the live 3D Camp Nou view */}
      <button
        type="button"
        aria-label="Close ticket modal"
        onClick={onClose}
        className="absolute inset-0 bg-[#050912]/74 transition-opacity"
      />

      {/* Modern Framed Container holding the cropped Spotify Camp Nou Pass Card */}
      <div
        className="relative z-10 w-full max-w-[660px] rounded-[28px] border border-white/24 bg-[#0b1528]/95 p-3 shadow-[0_32px_90px_rgba(0,0,0,0.72)] sm:p-4"
        style={{
          animation: 'modalPop 0.32s cubic-bezier(0.22, 1, 0.36, 1) both',
        }}
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute -right-2 -top-2 z-30 flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-[#0b1526]/95 text-[#dce6f5] shadow-lg transition-colors hover:bg-[#1a2b4c] hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Multi-Seat Selector Strip when checking out or viewing group tickets */}
        {isGroupBooking && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/14 bg-white/[0.04] px-3 py-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {items.map((item, idx) => {
                const isActive = idx === safeIndex;
                return (
                  <div
                    key={item.seat.id}
                    className={`inline-flex items-center rounded-full border text-[11px] font-semibold transition-all ${
                      isActive
                        ? 'border-[#f2b705] bg-[#f2b705] text-[#09111f]'
                        : 'border-white/16 bg-white/8 text-[#dce6f5] hover:border-white/35'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveIndex(idx)}
                      className="px-2.5 py-1 tabular-nums"
                    >
                      Sec {item.section.id} · R{item.seat.row} S{item.seat.seat}
                    </button>
                    {mode === 'checkout' && onRemovePendingSeat && items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          onRemovePendingSeat(item.seat.id);
                          if (safeIndex >= items.length - 1) {
                            setActiveIndex(Math.max(0, items.length - 2));
                          }
                        }}
                        aria-label={`Remove Section ${item.section.id} Row ${item.seat.row} Seat ${item.seat.seat}`}
                        className={`mr-1 flex h-4 w-4 items-center justify-center rounded-full transition-colors ${
                          isActive
                            ? 'text-[#09111f]/75 hover:bg-[#09111f]/15 hover:text-[#09111f]'
                            : 'text-[#a8bad4] hover:bg-white/15 hover:text-white'
                        }`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="shrink-0 pl-2 text-right">
              <div className="text-[9.5px] font-semibold uppercase tracking-[0.1em] text-[#9fb2cc]">
                {seatCount} TICKETS TOTAL
              </div>
              <div className="font-display text-xl font-extrabold leading-none tabular-nums text-[#f2b705]">
                ${totalPrice}
              </div>
            </div>
          </div>
        )}

        {/* Cropped Official Pass Card (top artwork preserved as-is; UI overlaid in white strip) */}
        <div
          className="relative w-full overflow-hidden rounded-[20px] shadow-[0_14px_40px_rgba(0,0,0,0.48)]"
          style={{ aspectRatio: '654 / 408' }}
        >
          <img
            src="/assets/camp-nou-pass.png"
            alt="FC Barcelona Spotify Camp Nou Pass"
            className="h-full w-full select-none object-cover"
            draggable={false}
          />

          {/* Ticket Details & QR Code precisely seated inside the card's white strip */}
          <div className="absolute bottom-[4.8%] left-[4.8%] right-[1.4%] top-[60.2%] flex items-center justify-between gap-2 px-3 py-1.5 text-[#0b1325] sm:gap-4 sm:px-5 sm:py-2">
            {mode === 'checkout' ? (
              <>
                {/* Left Column: Match & Seat Details */}
                <div className="flex min-w-0 flex-1 flex-col justify-between self-stretch py-0.5">
                  <div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[8px] font-bold uppercase tracking-[0.12em] text-[#7c1630] sm:text-[10px]">
                      <span>{match.competition} · {match.shortDate} · {match.time}</span>
                      <span className="hidden text-[#94a3b8] sm:inline">•</span>
                      <span className="hidden tabular-nums text-[#334155] sm:inline">
                        {ticketRef}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate font-display text-[17px] font-extrabold uppercase leading-none tracking-[0.02em] text-[#0b1325] sm:text-[26px]">
                      FC BARCELONA v {match.opponent}
                    </div>
                  </div>

                  {/* Seat Coordinates Strip */}
                  <div className="flex items-end justify-between gap-2 border-t border-slate-200 pt-1.5 sm:pt-2">
                    <div className="grid grid-cols-4 gap-2 sm:gap-4">
                      <div>
                        <div className="text-[7px] font-semibold tracking-[0.09em] text-slate-500 sm:text-[8.5px]">
                          SEC
                        </div>
                        <div className="font-display text-sm font-bold leading-none tabular-nums text-[#0b1325] sm:text-[21px]">
                          {section.id}
                        </div>
                      </div>
                      <div>
                        <div className="text-[7px] font-semibold tracking-[0.09em] text-slate-500 sm:text-[8.5px]">
                          ROW
                        </div>
                        <div className="font-display text-sm font-bold leading-none tabular-nums text-[#0b1325] sm:text-[21px]">
                          {seat.row}
                        </div>
                      </div>
                      <div>
                        <div className="text-[7px] font-semibold tracking-[0.09em] text-slate-500 sm:text-[8.5px]">
                          SEAT
                        </div>
                        <div className="font-display text-sm font-bold leading-none tabular-nums text-[#0b1325] sm:text-[21px]">
                          {seat.seat}
                        </div>
                      </div>
                      <div>
                        <div className="text-[7px] font-semibold tracking-[0.09em] text-slate-500 sm:text-[8.5px]">
                          GATE
                        </div>
                        <div className="font-display text-sm font-bold leading-none tabular-nums text-[#961635] sm:text-[21px]">
                          {gateNumber}
                        </div>
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="hidden text-[8px] font-medium text-slate-500 sm:block">
                        {TIER_CONFIGS[section.tier].label}
                      </div>
                      <div className="font-display text-base font-extrabold leading-none tabular-nums text-[#0b1325] sm:text-2xl">
                        ${displayPrice}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Perforated Divider */}
                <div className="h-[82%] w-px shrink-0 border-l border-dashed border-slate-300" />

                {/* Right Column: Clickable Scannable QR Code inside the white space */}
                <div className="flex shrink-0 flex-col items-center justify-center">
                  <button
                    type="button"
                    onClick={handleScanQr}
                    aria-label="Scan QR code to verify ticket"
                    className="group relative overflow-hidden rounded-xl border border-slate-300 bg-white p-1 shadow-sm transition-transform hover:scale-[1.03] active:scale-[0.98] sm:p-1.5"
                  >
                    {qrDataUrl ? (
                      <img
                        src={qrDataUrl}
                        alt={`QR code for ticket ${ticketRef}`}
                        className="h-14 w-14 object-contain sm:h-[82px] sm:w-[82px]"
                      />
                    ) : (
                      <div className="flex h-14 w-14 items-center justify-center sm:h-[82px] sm:w-[82px]">
                        <QrCode className="h-8 w-8 text-slate-400" />
                      </div>
                    )}

                    {/* Animated Laser Scan Sweep */}
                    {scanState === 'scanning' && (
                      <div className="pointer-events-none absolute inset-0 bg-[#0d1729]/12">
                        <div
                          className="absolute inset-x-0 h-[3px] bg-[#f2b705] shadow-[0_0_12px_3px_rgba(242,183,5,0.9)]"
                          style={{
                            animation: 'ticketScan 0.85s ease-in-out infinite alternate',
                          }}
                        />
                      </div>
                    )}

                    {/* Verified Check Overlay */}
                    {scanState === 'scanned' && (
                      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-[#091426]/72 text-white">
                        <div className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500 shadow sm:h-8 sm:w-8">
                          <Check className="h-4 w-4 stroke-[3]" />
                        </div>
                        <span className="mt-0.5 font-display text-[10px] font-bold tracking-wider sm:text-xs">
                          VERIFIED
                        </span>
                      </div>
                    )}
                  </button>
                  <span className="mt-1 text-[7px] font-bold tracking-[0.09em] text-slate-500 sm:text-[8.5px]">
                    {scanState === 'idle'
                      ? 'TAP TO SCAN'
                      : scanState === 'scanning'
                      ? 'SCANNING...'
                      : 'QR VERIFIED'}
                  </span>
                </div>
              </>
            ) : (
              /* SUCCESS STATE inside the card's white strip */
              <>
                <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-4">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 ring-2 ring-emerald-500/35 sm:h-12 sm:w-12">
                    <Check className="h-5 w-5 stroke-[2.8] sm:h-7 sm:w-7" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[8px] font-bold tracking-[0.12em] text-emerald-700 sm:text-[10px]">
                      {isGroupBooking
                        ? `GROUP CONFIRMED · PASS ${safeIndex + 1} OF ${seatCount}`
                        : `QR VERIFIED · ${ticketRef}`}
                    </div>
                    <div className="font-display text-lg font-extrabold leading-tight tracking-wide text-[#0b1325] sm:text-[26px]">
                      {isGroupBooking ? `${seatCount} TICKETS BOOKED` : 'BOOKING SUCCESSFUL'}
                    </div>
                    <div className="truncate text-[8.5px] font-medium tabular-nums text-slate-600 sm:text-[11px]">
                      v {match.opponent} · {match.shortDate} · Sec {section.id}, Row {seat.row}, Seat {seat.seat} ·{' '}
                      <span className="font-bold text-[#0b1325]">
                        {isGroupBooking ? `Total $${totalPrice}` : `$${displayPrice}`}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="shrink-0 rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
                  {qrDataUrl && (
                    <img
                      src={qrDataUrl}
                      alt={`Confirmed QR ${ticketRef}`}
                      className="h-14 w-14 object-contain sm:h-[78px] sm:w-[78px]"
                    />
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Glassmorphic Rounded Pill Action Bar underneath the pass card */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2.5 px-1 pt-0.5 sm:mt-4">
          {mode === 'checkout' ? (
            <>
              <p className="text-[11px] text-[#cbd7e8] sm:text-xs">
                {scanState === 'idle'
                  ? isGroupBooking
                    ? `Scan QR to verify, then lock all ${seatCount} group seats ($${totalPrice}).`
                    : 'Scan the QR code on the pass, then confirm your booking.'
                  : scanState === 'scanning'
                  ? 'Verifying Spotify Camp Nou match pass...'
                  : isGroupBooking
                  ? `QR verified. Ready to lock all ${seatCount} seats.`
                  : 'QR verified. Ready to lock your seat.'}
              </p>

              <div className="flex w-full items-center gap-2.5 sm:w-auto">
                {scanState !== 'scanned' && (
                  <button
                    type="button"
                    onClick={handleScanQr}
                    disabled={scanState === 'scanning'}
                    className="flex flex-1 items-center justify-center gap-2 rounded-full border border-white/22 bg-white/12 px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-white/20 disabled:opacity-60 sm:flex-none"
                  >
                    <ScanLine className="h-4 w-4 text-[#f2b705]" />
                    <span>{scanState === 'scanning' ? 'Scanning...' : 'Scan QR'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleConfirm}
                  className="flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#f2b705] px-5 py-2.5 font-display text-lg font-bold tracking-[0.06em] text-[#09111f] shadow-lg transition-colors hover:bg-[#ffcb2c] sm:flex-none"
                >
                  <Check className="h-4 w-4 stroke-[2.6]" />
                  <span>
                    {isGroupBooking
                      ? `CONFIRM ${seatCount} TICKETS · $${totalPrice}`
                      : 'CONFIRM BOOKING'}
                  </span>
                </button>
              </div>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={handleRelease}
                className="rounded-full border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-medium text-[#d4dfee] transition-colors hover:bg-white/18 hover:text-white"
              >
                {isGroupBooking ? 'Release this seat' : 'Release seat'}
              </button>

              <div className="flex flex-1 items-center justify-end gap-2.5 sm:flex-none">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-full border border-white/22 bg-white/12 px-4 py-2.5 font-display text-base font-semibold tracking-[0.06em] text-white transition-colors hover:bg-white/20"
                >
                  BACK TO STADIUM
                </button>
                <button
                  type="button"
                  onClick={() => setMode('handheld')}
                  className="flex items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#f2b705] px-5 py-2.5 font-display text-lg font-bold tracking-[0.06em] text-[#09111f] shadow-lg transition-colors hover:bg-[#ffcb2c]"
                >
                  <Ticket className="h-4 w-4" />
                  <span>{isGroupBooking ? `VIEW ${seatCount} TICKETS` : 'VIEW TICKET'}</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
