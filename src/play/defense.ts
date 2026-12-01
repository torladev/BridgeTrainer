// Motstandernes nivå i vanlig spill. Ingen av nivåene ser kort en motspiller ikke kan se.
import { type Card, type Deal, type Seat, type Suit, partnerOf } from '../engine/cards';
import { type PlayState, dummyOf, handOf, legalCards, openingLeader, robotCard, tricks } from './game';
import { ddsPosition } from './pbn';
import { solveBoard } from './dds';

export type DefenderLevel = 'lett' | 'middels' | 'sterk';

export const DEFENDER_LEVELS: { id: DefenderLevel; title: string; desc: string }[] = [
  { id: 'lett', title: 'Lett', desc: 'Følger vanlige regler, men gjør av og til feil.' },
  { id: 'middels', title: 'Middels', desc: 'Vanlige regler: annenhånd lavt, tredjehånd høyt, dekke honnør med honnør.' },
  { id: 'sterk', title: 'Sterk', desc: 'Prøver kortene sine i mange mulige fordelinger av kortene de ikke ser, og velger det beste.' },
];

/** Kortet en motspiller spiller på valgt nivå. */
export async function defenderCard(p: PlayState, seat: Seat, level: DefenderLevel): Promise<Card> {
  const legal = legalCards(p, seat);
  if (legal.length === 1) return legal[0];
  if (level === 'lett' && p.plays.length > 0 && Math.random() < 0.3) return legal[Math.floor(Math.random() * legal.length)];
  if (level !== 'sterk' || p.plays.length === 0) return robotCard(p, seat);
  return sampledCard(p, seat, legal);
}

/** Velger kortet som gir motspillet flest stikk i snitt over tilfeldige fordelinger av de ukjente kortene
 *  (makkers og spilleførers hånd), med vist renons respektert. Blindemann og egne kort er kjent. */
async function sampledCard(p: PlayState, seat: Seat, legal: Card[], samples = 10): Promise<Card> {
  const dummy = dummyOf(p);
  const partner = partnerOf(seat);
  const hidden: Seat[] = [partner, p.declarer].filter((s) => s !== dummy) as Seat[];
  const unseen = hidden.flatMap((s) => handOf(p, s));
  const counts = hidden.map((s) => handOf(p, s).length);
  const voids = new Map<Seat, Set<Suit>>(hidden.map((s) => [s, new Set()]));
  const t = tricks(p);
  for (const trick of [...t.completed.map((x) => x.cards), ...(t.current.length ? [t.current] : [])]) {
    const led = trick[0].card.suit;
    for (const x of trick) if (voids.has(x.seat) && x.card.suit !== led) voids.get(x.seat)!.add(led);
  }
  const played = (s: Seat) => p.plays.filter((x) => x.seat === s).map((x) => x.card);
  const total = new Map<string, number>();
  const key = (c: Card) => `${c.suit}${c.rank}`;
  for (let k = 0; k < samples; k++) {
    let parts: Card[][] = [];
    for (let tries = 0; tries < 100; tries++) {
      const pool = [...unseen];
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      parts = [pool.slice(0, counts[0]), pool.slice(counts[0])];
      if (hidden.every((s, i) => !parts[i].some((c) => voids.get(s)!.has(c.suit)))) break;
    }
    const deal: Deal = { ...p.deal };
    hidden.forEach((s, i) => (deal[s] = [...played(s), ...parts[i]]));
    const ft = await solveBoard(ddsPosition(deal, p.trump, openingLeader(p), p.plays, t.leader));
    for (let i = 0; i < ft.cards; i++) {
      const suit = (['S', 'H', 'D', 'C'] as Suit[])[ft.suit[i]];
      const ranks = [ft.rank[i], ...Array.from({ length: 13 }, (_, r) => r + 2).filter((r) => ft.equals[i] & (1 << r))];
      for (const r of ranks) total.set(key({ suit, rank: r }), (total.get(key({ suit, rank: r })) ?? 0) + ft.score[i]);
    }
  }
  // Høyest snitt; ved likhet det laveste kortet
  return [...legal].sort((a, b) => (total.get(key(b)) ?? 0) - (total.get(key(a)) ?? 0) || a.rank - b.rank)[0];
}
