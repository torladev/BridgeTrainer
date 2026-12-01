// Kort, hender, utdeling og håndvurdering.

export type Suit = 'C' | 'D' | 'H' | 'S';
export type Strain = Suit | 'N';
export type Seat = 'N' | 'E' | 'S' | 'W';

export interface Card {
  suit: Suit;
  rank: number; // 2–14 (14 = ess)
}
export type Hand = Card[];
export type Deal = Record<Seat, Hand>;

export const SUITS_DESC: Suit[] = ['S', 'H', 'D', 'C'];
export const STRAINS: Strain[] = ['C', 'D', 'H', 'S', 'N'];
export const SEATS: Seat[] = ['N', 'E', 'S', 'W'];

export const SUIT_SYMBOL: Record<Strain, string> = { C: '♣', D: '♦', H: '♥', S: '♠', N: 'NT' };
export const SUIT_NAME: Record<Suit, string> = { C: 'kløver', D: 'ruter', H: 'hjerter', S: 'spar' };
export const SEAT_NAME: Record<Seat, string> = { N: 'Nord', E: 'Øst', S: 'Syd', W: 'Vest' };
export const SEAT_SHORT: Record<Seat, string> = { N: 'N', E: 'Ø', S: 'S', W: 'V' };

export const isRed = (s: Strain) => s === 'H' || s === 'D';
export const isMajor = (s: Strain) => s === 'H' || s === 'S';

/** Norske valører: E, K, D, Kn. */
export function rankLabel(rank: number): string {
  return ({ 14: 'E', 13: 'K', 12: 'D', 11: 'Kn' } as Record<number, string>)[rank] ?? String(rank);
}

export function nextSeat(s: Seat, steps = 1): Seat {
  return SEATS[(SEATS.indexOf(s) + steps) % 4];
}
export const partnerOf = (s: Seat) => nextSeat(s, 2);

/** Enkel, seedbar tilfeldighetsgenerator (mulberry32), så samme spill kan spilles på nytt. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function dealCards(random: () => number): Deal {
  const deck: Card[] = [];
  for (const suit of SUITS_DESC) for (let rank = 2; rank <= 14; rank++) deck.push({ suit, rank });
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const deal = { N: [], E: [], S: [], W: [] } as Deal;
  deck.forEach((c, i) => deal[SEATS[i % 4]].push(c));
  for (const s of SEATS) deal[s] = sortHand(deal[s]);
  return deal;
}

/** Sorterer hånden med fargene vekselvis svart/rødt: ♠ ♥ ♣ ♦. */
export function sortHand(h: Hand): Hand {
  const order: Suit[] = ['S', 'H', 'C', 'D'];
  return [...h].sort((a, b) => order.indexOf(a.suit) - order.indexOf(b.suit) || b.rank - a.rank);
}

export interface HandInfo {
  hp: number;
  len: Record<Suit, number>;
  /** Lengdepoeng: ett poeng for hvert kort over fire i en farge. */
  lp: number;
  balanced: boolean;
  /** Antall av E, K, D i fargen. */
  top: Record<Suit, number>;
  /** Antall av E, K, D, Kn, 10 i fargen. */
  top5: Record<Suit, number>;
  aces: Suit[];
  kings: Suit[];
  longest: Suit;
}

export function handInfo(h: Hand): HandInfo {
  const len = { C: 0, D: 0, H: 0, S: 0 } as Record<Suit, number>;
  const top = { C: 0, D: 0, H: 0, S: 0 } as Record<Suit, number>;
  const top5 = { C: 0, D: 0, H: 0, S: 0 } as Record<Suit, number>;
  let hp = 0;
  const aces: Suit[] = [];
  const kings: Suit[] = [];
  for (const c of h) {
    len[c.suit]++;
    if (c.rank > 10) hp += c.rank - 10;
    if (c.rank >= 12) top[c.suit]++;
    if (c.rank >= 10) top5[c.suit]++;
    if (c.rank === 14) aces.push(c.suit);
    if (c.rank === 13) kings.push(c.suit);
  }
  const shape = SUITS_DESC.map((s) => len[s]).sort((a, b) => b - a).join('');
  const balanced = shape === '4333' || shape === '4432' || shape === '5332';
  const lp = SUITS_DESC.reduce((sum, s) => sum + Math.max(0, len[s] - 4), 0);
  // Lengste farge; ved lik lengde velges den høyeste.
  const longest = SUITS_DESC.reduce((best, s) => (len[s] > len[best] ? s : best), 'S' as Suit);
  return { hp, len, lp, balanced, top, top5, aces, kings, longest };
}

/** «God farge»: to av de tre høyeste honnørene, eller tre av de fem høyeste (E K D Kn 10). */
export const goodSuit = (h: HandInfo, s: Suit) => h.top[s] >= 2 || h.top5[s] >= 3;
