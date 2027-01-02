export type TierId = 'lower' | 'vip' | 'club' | 'upper';

export type ViewMode = 'overview' | 'section' | 'seat' | 'blockView';

export interface ArenaTierConfig {
  id: TierId;
  label: string;
  innerOffset: number; // outward from football pitch touchline perimeter
  rows: number;
  rowDepth: number;
  baseY: number;
  rowRise: number;
  seatHeight: number;
}

export interface SeatRecord {
  id: string; // e.g. "205-5-13"
  sectionId: string;
  row: number; // 1-indexed from front of tier
  seat: number; // 1-indexed left-to-right facing pitch
  status: 'available' | 'taken';
  price: number;
}

export interface ArenaSection {
  id: string;
  tier: TierId;
  name: string;
  zoneLabel: string;
  description: string;
  price: number;
  sStart: number; // normalized [0, 1) around perimeter
  sEnd: number;
  rowCount: number;
  seatsPerRow: number;
  seats: SeatRecord[];
  availableCount: number;
}

export interface PerimeterSample {
  x: number;
  z: number;
  nx: number; // outward normal x
  nz: number; // outward normal z
  tx: number; // tangent x along increasing s
  tz: number; // tangent z along increasing s
}

// Camp Nou football pitch core dimensions (meters, authentic 105x68 aspect ratio)
export const RINK_HX = 42.0; // Pitch half-length
export const RINK_HZ = 27.2; // Pitch half-width
export const RINK_CR = 6.2;  // Subtle rounded inner stadium bowl corner radius

// Concentric oval-rounded-rectangle Spotify Camp Nou 3-tier + VIP Balcony Hospitality dimensions
export const TIER_CONFIGS: Record<TierId, ArenaTierConfig> = {
  lower: {
    id: 'lower',
    label: '1st Tier',
    innerOffset: 5.2,
    rows: 11,
    rowDepth: 0.78, // leaves clean 2.8m concourse ledge directly beneath 2nd Tier for VIP Boxes & Counter
    baseY: 1.4,
    rowRise: 0.44,
    seatHeight: 0.92,
  },
  vip: {
    id: 'vip',
    label: 'VIP Box',
    innerOffset: 14.12,
    rows: 2,
    rowDepth: 0.88,
    baseY: 6.55,
    rowRise: 0.28,
    seatHeight: 1.08,
  },
  club: {
    id: 'club',
    label: '2nd Tier',
    innerOffset: 16.65,
    rows: 11, // slightly taller 2nd tier so the garnet->blue gradient, CAMP NOU & Spotify logo look bold and crisp
    rowDepth: 0.88,
    baseY: 9.3,
    rowRise: 0.51,
    seatHeight: 0.95,
  },
  upper: {
    id: 'upper',
    label: '3rd Tier',
    innerOffset: 27.2,
    rows: 10,
    rowDepth: 0.98,
    baseY: 17.8,
    rowRise: 0.72,
    seatHeight: 0.94,
  },
};

export const TIER_ORDER: TierId[] = ['lower', 'vip', 'club', 'upper'];

/** Returns formatted stadium gate label (VIP suites use exclusive VIP gates). */
export function getSectionGateLabel(sectionId: string): string {
  if (sectionId.startsWith('V')) {
    return `VIP ${sectionId.slice(1)}`;
  }
  const num = Number(sectionId);
  return String(Number.isFinite(num) ? 10 + (num % 18) : 14);
}

export function getRoundedRectPerimeter(offset: number): number {
  const halfStraightX = RINK_HX - RINK_CR;
  const halfStraightZ = RINK_HZ - RINK_CR;
  const r = RINK_CR + offset;
  return 4 * halfStraightX + 4 * halfStraightZ + 2 * Math.PI * r;
}

export function sampleRoundedRect(offset: number, sInput: number): PerimeterSample {
  const s = ((sInput % 1) + 1) % 1;
  const hx = RINK_HX - RINK_CR;
  const hz = RINK_HZ - RINK_CR;
  const r = RINK_CR + offset;

  const segN = 2 * hx;
  const segArc = (Math.PI / 2) * r;
  const segE = 2 * hz;
  const segS = 2 * hx;
  const segW = 2 * hz;
  const total = segN + segE + segS + segW + 4 * segArc;

  let d = s * total;

  // 1. North straight (-Z), going +X from -hx to +hx (Lateral — CAMP NOU lettering)
  if (d <= segN) {
    return { x: -hx + d, z: -(hz + r), nx: 0, nz: -1, tx: 1, tz: 0 };
  }
  d -= segN;

  // 2. North-East corner arc
  if (d <= segArc) {
    const a = -Math.PI / 2 + d / r;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    return { x: hx + r * ca, z: -hz + r * sa, nx: ca, nz: sa, tx: -sa, tz: ca };
  }
  d -= segArc;

  // 3. East straight (+X, Gol Nord — yellow Spotify sound-wave emblem!)
  if (d <= segE) {
    return { x: hx + r, z: -hz + d, nx: 1, nz: 0, tx: 0, tz: 1 };
  }
  d -= segE;

  // 4. South-East corner arc
  if (d <= segArc) {
    const a = d / r;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    return { x: hx + r * ca, z: hz + r * sa, nx: ca, nz: sa, tx: -sa, tz: ca };
  }
  d -= segArc;

  // 5. South straight (+Z, Tribuna)
  if (d <= segS) {
    return { x: hx - d, z: hz + r, nx: 0, nz: 1, tx: -1, tz: 0 };
  }
  d -= segS;

  // 6. South-West corner arc
  if (d <= segArc) {
    const a = Math.PI / 2 + d / r;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    return { x: -hx + r * ca, z: hz + r * sa, nx: ca, nz: sa, tx: -sa, tz: ca };
  }
  d -= segArc;

  // 7. West straight (-X, Gol Sud — hero corner section 205!)
  if (d <= segW) {
    return { x: -(hx + r), z: hz - d, nx: -1, nz: 0, tx: 0, tz: -1 };
  }
  d -= segW;

  // 8. North-West corner arc
  const a = Math.PI + Math.min(d / r, Math.PI / 2);
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  return { x: -hx + r * ca, z: -hz + r * sa, nx: ca, nz: sa, tx: -sa, tz: ca };
}

/**
 * Computes exact 3D world position for a seat inside any Camp Nou section.
 */
export function getSeatWorldPosition(
  section: ArenaSection,
  row: number,
  seat: number,
  rowPadFraction = 0.5,
  aislePad = 0.011
): {
  x: number;
  y: number;
  z: number;
  nx: number;
  nz: number;
  yawFacingRink: number;
  s: number;
  offset: number;
} {
  const tier = TIER_CONFIGS[section.tier];
  const offset = tier.innerOffset + (row - 1 + rowPadFraction) * tier.rowDepth;
  const y = tier.baseY + (row - 1) * tier.rowRise;

  const span = section.sEnd - section.sStart;
  const usableStart = section.sStart + aislePad * span * 4.5;
  const usableEnd = section.sEnd - aislePad * span * 4.5;
  const t = section.seatsPerRow <= 1 ? 0.5 : (seat - 1) / (section.seatsPerRow - 1);
  const s = usableEnd - t * (usableEnd - usableStart);
  const p = sampleRoundedRect(offset, s);
  const yawFacingRink = Math.atan2(-p.nx, -p.nz);

  return { x: p.x, y, z: p.z, nx: p.nx, nz: p.nz, yawFacingRink, s, offset };
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seatNoise(s: number, row: number): number {
  const n = Math.sin(s * 743.13 + row * 19.7) * 43758.5453;
  return n - Math.floor(n);
}

interface RawSectionDef {
  id: string;
  tier: TierId;
  sStart: number;
  sEnd: number;
  name: string;
  zoneLabel: string;
  description: string;
  price: number;
  seatsPerRow: number;
  openRate: number;
}

function buildSectionDefinitions(): RawSectionDef[] {
  const defs: RawSectionDef[] = [];

  const zoneTemplates: Array<{
    s0: number;
    s1: number;
    shortName: string;
    lowerId: string;
    clubId: string;
    upperId: string;
    priceL: number;
    priceC: number;
    priceU: number;
    seatsL: number;
    seatsC: number;
    seatsU: number;
    openRate: number;
  }> = [
    // Lateral (North straight — bold yellow "CAMP NOU" mosaic on 2nd tier!)
    { s0: 0.006, s1: 0.062, shortName: 'Lateral West', lowerId: '101', clubId: '201', upperId: '301', priceL: 235, priceC: 295, priceU: 138, seatsL: 16, seatsC: 24, seatsU: 18, openRate: 0.36 },
    { s0: 0.065, s1: 0.122, shortName: 'Lateral Center Left', lowerId: '102', clubId: '202', upperId: '302', priceL: 285, priceC: 360, priceU: 165, seatsL: 18, seatsC: 24, seatsU: 20, openRate: 0.28 },
    { s0: 0.125, s1: 0.182, shortName: 'Lateral Center Right', lowerId: '103', clubId: '203', upperId: '303', priceL: 285, priceC: 360, priceU: 165, seatsL: 18, seatsC: 28, seatsU: 20, openRate: 0.31 },
    { s0: 0.185, s1: 0.242, shortName: 'Lateral East', lowerId: '104', clubId: '204', upperId: '304', priceL: 235, priceC: 295, priceU: 138, seatsL: 16, seatsC: 20, seatsU: 18, openRate: 0.42 },

    // Gol Nord (+X goal end — iconic yellow Spotify sound-wave emblem on 2nd tier!)
    { s0: 0.246, s1: 0.314, shortName: 'Lateral Corner North', lowerId: '108', clubId: '208', upperId: '308', priceL: 210, priceC: 255, priceU: 122, seatsL: 16, seatsC: 20, seatsU: 18, openRate: 0.45 },
    { s0: 0.318, s1: 0.376, shortName: 'Gol Nord Left', lowerId: '109', clubId: '209', upperId: '309', priceL: 185, priceC: 230, priceU: 112, seatsL: 15, seatsC: 28, seatsU: 17, openRate: 0.44 },
    { s0: 0.380, s1: 0.436, shortName: 'Gol Nord Right', lowerId: '110', clubId: '210', upperId: '310', priceL: 185, priceC: 230, priceU: 112, seatsL: 15, seatsC: 24, seatsU: 17, openRate: 0.38 },
    { s0: 0.440, s1: 0.502, shortName: 'Tribuna Corner North', lowerId: '111', clubId: '211', upperId: '311', priceL: 215, priceC: 265, priceU: 126, seatsL: 16, seatsC: 20, seatsU: 18, openRate: 0.47 },

    // Tribuna (South straight — main stand)
    { s0: 0.506, s1: 0.562, shortName: 'Tribuna North', lowerId: '112', clubId: '212', upperId: '312', priceL: 265, priceC: 340, priceU: 155, seatsL: 16, seatsC: 19, seatsU: 18, openRate: 0.37 },
    { s0: 0.565, s1: 0.622, shortName: 'Tribuna Central East', lowerId: '113', clubId: '213', upperId: '313', priceL: 340, priceC: 420, priceU: 185, seatsL: 18, seatsC: 21, seatsU: 20, openRate: 0.25 },
    { s0: 0.625, s1: 0.682, shortName: 'Tribuna Central West', lowerId: '114', clubId: '214', upperId: '314', priceL: 340, priceC: 420, priceU: 185, seatsL: 18, seatsC: 21, seatsU: 20, openRate: 0.29 },
    { s0: 0.685, s1: 0.742, shortName: 'Tribuna South', lowerId: '115', clubId: '215', upperId: '315', priceL: 265, priceC: 340, priceU: 155, seatsL: 16, seatsC: 19, seatsU: 18, openRate: 0.40 },

    // Gol Sud (-X goal end, hero corner section 205!)
    { s0: 0.746, s1: 0.812, shortName: 'Gol Sud Corner', lowerId: '105', clubId: '205', upperId: '325', priceL: 215, priceC: 245, priceU: 124, seatsL: 16, seatsC: 19, seatsU: 18, openRate: 0.66 },
    { s0: 0.816, s1: 0.874, shortName: 'Gol Sud Left', lowerId: '106', clubId: '206', upperId: '326', priceL: 188, priceC: 235, priceU: 115, seatsL: 15, seatsC: 19, seatsU: 17, openRate: 0.56 },
    { s0: 0.878, s1: 0.934, shortName: 'Gol Sud Right', lowerId: '107', clubId: '207', upperId: '327', priceL: 188, priceC: 235, priceU: 115, seatsL: 15, seatsC: 19, seatsU: 17, openRate: 0.46 },
    { s0: 0.938, s1: 0.995, shortName: 'Lateral Corner South', lowerId: '116', clubId: '216', upperId: '328', priceL: 210, priceC: 255, priceU: 124, seatsL: 16, seatsC: 19, seatsU: 18, openRate: 0.50 },
  ];

  for (const z of zoneTemplates) {
    // Realistic tier demand curve: 1st Tier pitchside fills fastest (Red/Yellow), 2nd Tier balanced, 3rd Tier most open (Green)
    const lowerRate = Math.max(0.14, Math.min(0.68, z.openRate * 0.72));
    const clubRate = z.clubId === '205' ? 0.66 : Math.max(0.18, Math.min(0.68, z.openRate * 0.9));
    const upperRate = Math.max(0.32, Math.min(0.76, z.openRate * 1.28));

    defs.push({
      id: z.lowerId,
      tier: 'lower',
      sStart: z.s0,
      sEnd: z.s1,
      name: z.shortName,
      zoneLabel: `${z.shortName.toUpperCase()}, 1ST TIER`,
      description: 'Pitchside touchline energy, low-angle immersion',
      price: z.priceL,
      seatsPerRow: z.seatsL,
      openRate: lowerRate,
    });

    defs.push({
      id: z.clubId,
      tier: 'club',
      sStart: z.s0,
      sEnd: z.s1,
      name: z.shortName,
      zoneLabel: `${z.shortName.toUpperCase()}, 2ND TIER`,
      description: 'Padded seats, panoramic VIP lounge access',
      price: z.priceC,
      seatsPerRow: z.seatsC,
      openRate: clubRate,
    });

    defs.push({
      id: z.upperId,
      tier: 'upper',
      sStart: z.s0,
      sEnd: z.s1,
      name: z.shortName,
      zoneLabel: `${z.shortName.toUpperCase()}, 3RD TIER`,
      description: 'Full tactical pitch overview, high elevation',
      price: z.priceU,
      seatsPerRow: z.seatsU,
      openRate: upperRate,
    });
  }

  // Exclusive Camp Nou VIP Hospitality Boxes & VIP Counter Suites:
  // V1-V4 sit directly below the iconic yellow "CAMP NOU" mosaic on Lateral North; V5-V6 on Tribuna Central South.
  const vipSuites: RawSectionDef[] = [
    {
      id: 'V1',
      tier: 'vip',
      sStart: 0.032,
      sEnd: 0.076,
      name: 'VIP Lounge West',
      zoneLabel: 'CAMP NOU VIP LOUNGE · BOX 1',
      description: 'Leather lounge armchairs, private VIP counter & gourmet catering',
      price: 780,
      seatsPerRow: 10,
      openRate: 0.64,
    },
    {
      id: 'V2',
      tier: 'vip',
      sStart: 0.079,
      sEnd: 0.123,
      name: 'Presidential VIP Box',
      zoneLabel: 'PRESIDENTIAL VIP BOX · COUNTER',
      description: 'Centerline directly beneath CAMP NOU, VIP hospitality bar & lounge',
      price: 1150,
      seatsPerRow: 10,
      openRate: 0.66,
    },
    {
      id: 'V3',
      tier: 'vip',
      sStart: 0.126,
      sEnd: 0.170,
      name: 'Legends VIP Suite',
      zoneLabel: 'LEGENDS VIP SUITE · COUNTER',
      description: 'Midfield executive leather seats with backlit VIP bar counter',
      price: 1150,
      seatsPerRow: 10,
      openRate: 0.36,
    },
    {
      id: 'V4',
      tier: 'vip',
      sStart: 0.173,
      sEnd: 0.217,
      name: 'VIP Lounge East',
      zoneLabel: 'CAMP NOU VIP LOUNGE · BOX 4',
      description: 'Elevated glass-balcony armchairs with full VIP lounge service',
      price: 780,
      seatsPerRow: 10,
      openRate: 0.62,
    },
    {
      id: 'V5',
      tier: 'vip',
      sStart: 0.566,
      sEnd: 0.622,
      name: 'Tribuna VIP East',
      zoneLabel: 'TRIBUNA PRESIDENTIAL VIP · BOX 5',
      description: 'Main stand director balcony directly above team dugouts',
      price: 1250,
      seatsPerRow: 12,
      openRate: 0.18,
    },
    {
      id: 'V6',
      tier: 'vip',
      sStart: 0.626,
      sEnd: 0.682,
      name: 'Tribuna VIP West',
      zoneLabel: 'TRIBUNA PRESIDENTIAL VIP · BOX 6',
      description: 'Executive armchairs, private VIP reception counter & champagne bar',
      price: 1250,
      seatsPerRow: 12,
      openRate: 0.38,
    },
  ];

  defs.push(...vipSuites);

  return defs;
}

export const ARENA_SECTIONS: ArenaSection[] = buildSectionDefinitions().map((def) => {
  const tierCfg = TIER_CONFIGS[def.tier];
  const rand = mulberry32(hashSeed(`campnou-${def.id}`));
  const seats: SeatRecord[] = [];
  let availableCount = 0;

  for (let r = 1; r <= tierCfg.rows; r++) {
    for (let s = 1; s <= def.seatsPerRow; s++) {
      const clusterWave = Math.sin(r * 0.85 + s * 0.5) * 0.22;
      let isAvailable = rand() + clusterWave < def.openRate;

      // Guarantee hero seats in 205 (Row 5, Seat 13 and neighboring block) & prime VIP center seats
      if (def.id === '205' && r >= 3 && r <= 7 && s >= 10 && s <= 16) {
        isAvailable = true;
      }
      if (def.tier === 'vip') {
        if (def.id === 'V5') {
          if (r === 1 && s >= 5 && s <= 6) isAvailable = true;
        } else if (def.id === 'V3' || def.id === 'V6') {
          if (r === 1 && s >= 5 && s <= 7) isAvailable = true;
        } else if (s >= 4 && s <= 7) {
          isAvailable = true;
        }
      }

      if (isAvailable) availableCount++;
      seats.push({
        id: `${def.id}-${r}-${s}`,
        sectionId: def.id,
        row: r,
        seat: s,
        status: isAvailable ? 'available' : 'taken',
        price: def.price,
      });
    }
  }

  return {
    id: def.id,
    tier: def.tier,
    name: def.name,
    zoneLabel: def.zoneLabel,
    description: def.description,
    price: def.price,
    sStart: def.sStart,
    sEnd: def.sEnd,
    rowCount: tierCfg.rows,
    seatsPerRow: def.seatsPerRow,
    seats,
    availableCount,
  };
});

export function getSectionById(id: string | null): ArenaSection | undefined {
  if (!id) return undefined;
  return ARENA_SECTIONS.find((s) => s.id === id);
}

export type SectionAvailabilityLevel = 'high' | 'medium' | 'low';

export interface SectionAvailabilityInfo {
  remainingCount: number;
  totalCount: number;
  ratio: number;
  level: SectionAvailabilityLevel;
  label: string;
  fillHex: number;
  borderHex: number;
  dotClass: string;
  textClass: string;
  calloutBorderClass: string;
  badgeClass: string;
}

/**
 * Computes theater/cinema-style availability status for a stadium block:
 * - Green (high): >= 46% tickets remaining
 * - Yellow (medium): 26% - 45% tickets remaining
 * - Red (low): < 26% tickets remaining
 */
export function getSectionAvailability(
  section: ArenaSection,
  heldSeatIds?: Set<string>
): SectionAvailabilityInfo {
  const totalCount = Math.max(1, section.seats.length);
  let remainingCount = section.availableCount;

  if (heldSeatIds && heldSeatIds.size > 0) {
    let heldOpenInSec = 0;
    const prefix = `${section.id}-`;
    for (const seatId of heldSeatIds) {
      if (seatId.startsWith(prefix)) {
        const rec = section.seats.find((s) => s.id === seatId);
        if (rec && rec.status === 'available') {
          heldOpenInSec++;
        }
      }
    }
    remainingCount = Math.max(0, remainingCount - heldOpenInSec);
  }

  const ratio = remainingCount / totalCount;

  if (ratio >= 0.46) {
    return {
      remainingCount,
      totalCount,
      ratio,
      level: 'high',
      label: 'Available',
      fillHex: 0x19d68c,
      borderHex: 0x8cffcf,
      dotClass: 'bg-[#19d68c]',
      textClass: 'text-[#3ef0a8]',
      calloutBorderClass: 'border-[#19d68c]/60',
      badgeClass: 'border-[#19d68c]/45 bg-[#19d68c]/16 text-[#5df5b8]',
    };
  }

  if (ratio >= 0.26) {
    return {
      remainingCount,
      totalCount,
      ratio,
      level: 'medium',
      label: 'Filling fast',
      fillHex: 0xf2b705,
      borderHex: 0xfff1a8,
      dotClass: 'bg-[#f2b705]',
      textClass: 'text-[#f6c940]',
      calloutBorderClass: 'border-[#f2b705]/60',
      badgeClass: 'border-[#f2b705]/45 bg-[#f2b705]/16 text-[#fad155]',
    };
  }

  return {
    remainingCount,
    totalCount,
    ratio,
    level: 'low',
    label: remainingCount === 0 ? 'Sold out' : 'Few seats left',
    fillHex: 0xef4444,
    borderHex: 0xffa8a8,
    dotClass: 'bg-[#ef4444]',
    textClass: 'text-[#ff7878]',
    calloutBorderClass: 'border-[#ef4444]/65',
    badgeClass: 'border-[#ef4444]/50 bg-[#ef4444]/18 text-[#ff8a8a]',
  };
}

/**
 * Crisp 1:1 seat-column bitmap glyphs for yellow "CAMP NOU" mosaic on Lateral 2nd Tier.
 * Assigned directly inside flat sections 201 ("CA"), 202 ("MP"), and 203 ("NOU") so no
 * section aisle ever slices a letter and "U" stays strictly inside the flat straight wall.
 */
const CAMP_NOU_GLYPHS: Record<string, string[]> = {
  C: [
    '01111',
    '11000',
    '11000',
    '11000',
    '11000',
    '11000',
    '01111',
  ],
  A: [
    '01110',
    '11011',
    '11011',
    '11111',
    '11011',
    '11011',
    '11011',
  ],
  M: [
    '1100011',
    '1110111',
    '1111111',
    '1101011',
    '1100011',
    '1100011',
    '1100011',
  ],
  P: [
    '11110',
    '11011',
    '11011',
    '11110',
    '11000',
    '11000',
    '11000',
  ],
  N: [
    '110011',
    '111011',
    '111111',
    '110111',
    '110011',
    '110011',
    '110011',
  ],
  O: [
    '01110',
    '11011',
    '11011',
    '11011',
    '11011',
    '11011',
    '01110',
  ],
  U: [
    '11011',
    '11011',
    '11011',
    '11011',
    '11011',
    '11011',
    '01110',
  ],
};

function composeSectionRows(parts: Array<string | number>, padL: number, padR: number): string[] {
  const rows = Array.from({ length: 7 }, () => '0'.repeat(padL));
  for (const part of parts) {
    if (typeof part === 'number') {
      const gap = '0'.repeat(part);
      for (let y = 0; y < 7; y++) rows[y] += gap;
    } else {
      const glyph = CAMP_NOU_GLYPHS[part];
      for (let y = 0; y < 7; y++) rows[y] += glyph[y];
    }
  }
  const tail = '0'.repeat(padR);
  for (let y = 0; y < 7; y++) rows[y] += tail;
  return rows;
}

const CAMP_NOU_SECTION_GRIDS: Record<string, string[]> = {
  // 201 (24 seats): "C A" — 100% flat North straight, zero curve clipping
  '201': composeSectionRows(['C', 3, 'A'], 7, 4),
  // 202 (24 seats): "M P" — tight spacing to "A" across aisle, crisp word gap after "P"
  '202': composeSectionRows(['M', 3, 'P'], 2, 7),
  // 203 (28 seats): "N O U" — 6-seat right pad keeps "U" cleanly before NE corner curve
  '203': composeSectionRows(['N', 2, 'O', 2, 'U'], 2, 6),
};

export function isCampNouYellowSeat(
  s: number,
  row: number,
  sectionId?: string,
  seatNum?: number,
  seatsPerRow?: number
): boolean {
  const rStart = 3;
  const rEnd = 9;
  if (row < rStart || row > rEnd) return false;
  const bitmapRow = rEnd - row; // row 9 = top (0), row 3 = bottom (6)

  if (sectionId && seatNum !== undefined && seatsPerRow !== undefined) {
    const grid = CAMP_NOU_SECTION_GRIDS[sectionId];
    if (!grid) return false;
    // Note: in getSeatWorldPosition(), seat=1 sits at usableEnd (+X right) and seat=N at usableStart (-X left)
    const colIdx = seatsPerRow - seatNum;
    if (colIdx < 0 || colIdx >= grid[bitmapRow].length) return false;
    return grid[bitmapRow][colIdx] === '1';
  }

  return false;
}

/**
 * Evaluates the iconic Spotify yellow circle with 3 tilted blue sound waves
 * centered entirely inside flat Gol Nord section 209 (zero aisle slicing, zero corner clipping).
 */
export function getSpotifyEmblemColor(
  s: number,
  row: number,
  sectionId?: string,
  seatNum?: number,
  seatsPerRow?: number
): 'yellow' | 'blue' | null {
  let u: number;
  if (sectionId !== undefined) {
    if (sectionId !== '209' || seatNum === undefined || seatsPerRow === undefined || seatsPerRow <= 1) {
      return null;
    }
    // Left-to-right facing pitch: seat=N is North (-Z, left), seat=1 is South (+Z, right)
    const colNorm = (seatsPerRow - seatNum) / (seatsPerRow - 1);
    u = (colNorm - 0.5) / 0.38;
  } else {
    u = (s - 0.347) / 0.020;
  }

  const v = (row - 6.0) / 4.6;
  const dist = Math.hypot(u, v);
  if (dist > 1.0) return null;

  // Slightly tilted acoustic wave arcs framed cleanly inside a solid yellow border
  const ang = -0.08;
  const ru = u * Math.cos(ang) - v * Math.sin(ang);
  const rv = u * Math.sin(ang) + v * Math.cos(ang);

  const arch = -0.18 * ru * ru;
  const wave1 = Math.abs(rv - (0.4 + arch)) < 0.135 && Math.abs(ru) < 0.58;
  const wave2 = Math.abs(rv - arch) < 0.125 && Math.abs(ru) < 0.5;
  const wave3 = Math.abs(rv - (-0.4 + arch)) < 0.12 && Math.abs(ru) < 0.38;

  if (wave1 || wave2 || wave3) {
    return 'blue';
  }
  return 'yellow';
}

/**
 * Exact renovated Spotify Camp Nou seat color palette & dithered gradient:
 *  - 1st Tier (lower): Solid rich crimson-garnet (#8E1E34)
 *  - 2nd Tier (club): Smooth stippled gradient from garnet-red bottom -> Barça royal blue top,
 *    with golden yellow CAMP NOU lettering on Lateral and yellow Spotify sound-wave emblem on Gol Nord!
 *  - 3rd Tier (upper): Crisp pale architectural silver-white bowl seating (#D5DBE3)
 */
export function getSeatBaseHex(
  tier: TierId,
  row: number,
  s: number,
  sectionId?: string,
  seatNum?: number,
  seatsPerRow?: number
): number {
  if (tier === 'vip') {
    // Rich imperial burgundy-gold executive leather armchairs for Camp Nou VIP Lounge & Presidential Boxes
    return row === 1 ? 0xd9a726 : 0x7a1430;
  }

  if (tier === 'lower') {
    // Rich uniform garnet-crimson lower bowl matching image 1
    const slight = seatNoise(s, row) * 0.08;
    return slight > 0.04 ? 0x911f37 : 0x821a30;
  }

  if (tier === 'upper') {
    // Crisp architectural pale grey-white upper deck matching image 1!
    const slight = seatNoise(s, row);
    return slight > 0.5 ? 0xdde2e8 : 0xcbd3dc;
  }

  // 2nd Tier (Club):
  // 1) Check Gol Nord yellow Spotify emblem (strictly inside flat section 209)
  const spotify = getSpotifyEmblemColor(s, row, sectionId, seatNum, seatsPerRow);
  if (spotify === 'yellow') return 0xf7c924;
  if (spotify === 'blue') return 0x1860b8;

  // 2) Check Lateral bold yellow "CAMP NOU" lettering (strictly inside sections 201–203)
  if (isCampNouYellowSeat(s, row, sectionId, seatNum, seatsPerRow)) return 0xf7c924;

  // 3) Dithered garnet-to-royal-blue gradient going from row 1 (garnet) to row 11 (blue)
  const totalRows = TIER_CONFIGS.club.rows;
  const t = (row - 1) / (totalRows - 1); // 0 bottom -> 1 top
  // Slight organic wave across sections just like the real Spotify Camp Nou seat mosaic
  const waveBias = Math.sin(s * Math.PI * 16) * 0.14;
  const blueProbability = Math.pow(Math.max(0, Math.min(1, t + waveBias)), 1.05);
  const rnd = seatNoise(s, row);

  if (rnd < blueProbability) {
    return rnd < blueProbability * 0.45 ? 0x1962bd : 0x14509e; // Vibrant Barça royal blue
  }
  return rnd > 0.8 ? 0x9a213b : 0x881b33; // Deep Barça crimson-garnet
}
