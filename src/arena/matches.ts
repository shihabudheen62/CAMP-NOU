export interface MatchFixture {
  id: string;
  code: string;
  opponent: string;
  opponentShort: string;
  competition: string;
  dateLabel: string;
  shortDate: string;
  time: string;
  priceMultiplier: number;
  tag: string;
  tagTone: 'gold' | 'blue' | 'garnet' | 'emerald';
}

export const UPCOMING_MATCHES: MatchFixture[] = [
  {
    id: 'fcb-rma-2027-04-24',
    code: 'ELC',
    opponent: 'Real Madrid',
    opponentShort: 'RMA',
    competition: 'La Liga',
    dateLabel: 'Saturday 24 April 2027',
    shortDate: '24/04/2027',
    time: '21:00',
    priceMultiplier: 1.0,
    tag: 'El Clásico',
    tagTone: 'gold',
  },
  {
    id: 'fcb-atm-2027-05-02',
    code: 'ATM',
    opponent: 'Atlético Madrid',
    opponentShort: 'ATM',
    competition: 'La Liga',
    dateLabel: 'Sunday 2 May 2027',
    shortDate: '02/05/2027',
    time: '20:45',
    priceMultiplier: 0.85,
    tag: 'Big Match',
    tagTone: 'garnet',
  },
  {
    id: 'fcb-bay-2027-05-05',
    code: 'UCL',
    opponent: 'Bayern Munich',
    opponentShort: 'BAY',
    competition: 'Champions League',
    dateLabel: 'Wednesday 5 May 2027',
    shortDate: '05/05/2027',
    time: '21:00',
    priceMultiplier: 1.15,
    tag: 'Semi-Final',
    tagTone: 'blue',
  },
  {
    id: 'fcb-esp-2027-05-09',
    code: 'DER',
    opponent: 'RCD Espanyol',
    opponentShort: 'ESP',
    competition: 'La Liga',
    dateLabel: 'Sunday 9 May 2027',
    shortDate: '09/05/2027',
    time: '18:30',
    priceMultiplier: 0.72,
    tag: 'Barcelona Derby',
    tagTone: 'garnet',
  },
  {
    id: 'fcb-ath-2027-05-16',
    code: 'ATH',
    opponent: 'Athletic Club',
    opponentShort: 'ATH',
    competition: 'Copa del Rey',
    dateLabel: 'Sunday 16 May 2027',
    shortDate: '16/05/2027',
    time: '21:30',
    priceMultiplier: 0.78,
    tag: 'Home Leg',
    tagTone: 'emerald',
  },
  {
    id: 'fcb-rso-2027-05-23',
    code: 'RSO',
    opponent: 'Real Sociedad',
    opponentShort: 'RSO',
    competition: 'La Liga',
    dateLabel: 'Sunday 23 May 2027',
    shortDate: '23/05/2027',
    time: '19:00',
    priceMultiplier: 0.65,
    tag: 'Season Finale',
    tagTone: 'blue',
  },
];

export const DEFAULT_MATCH_ID = UPCOMING_MATCHES[0].id;

export function getMatchById(matchId: string | undefined | null): MatchFixture {
  return UPCOMING_MATCHES.find((m) => m.id === matchId) ?? UPCOMING_MATCHES[0];
}

export function getMatchTicketPrice(basePrice: number, match: MatchFixture): number {
  return Math.round((basePrice * match.priceMultiplier) / 5) * 5;
}

/** Encode match + seat into a unique booking key so seats can be booked per match date. */
export function makeBookingKey(matchId: string, seatId: string): string {
  return `${matchId}__${seatId}`;
}

export function parseBookingKey(key: string): { matchId: string; seatId: string } {
  const idx = key.indexOf('__');
  if (idx === -1) {
    return { matchId: DEFAULT_MATCH_ID, seatId: key };
  }
  return {
    matchId: key.slice(0, idx),
    seatId: key.slice(idx + 2),
  };
}
