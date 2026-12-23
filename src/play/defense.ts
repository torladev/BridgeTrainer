// Robotene som spiller kort. Ingen av dem ser kort de ikke skulle sett ved bordet.
import type { Card, Seat, Suit } from '../engine/cards';
import { type PlayState, defending, dummyOf, handOf, legalCards, openingLeader, robotCard, tricks } from './game';
import { ddsPosition } from './pbn';
import { solveBoard } from './dds';
import { hiddenFrom, sampleHands } from './sample';
import { signal } from './signals';

export type DefenderLevel = 'lett' | 'middels' | 'sterk';

export const DEFENDER_LEVELS: { id: DefenderLevel; title: string; desc: string }[] = [
  { id: 'lett', title: 'Lett', desc: 'Følger vanlige regler, men gjør av og til feil.' },
  { id: 'middels', title: 'Middels', desc: 'Spiller fornuftig, uten å regne på alt.' },
  { id: 'sterk', title: 'Sterk', desc: 'Prøver kortene sine i mange mulige fordelinger av kortene de ikke ser, og bruker det som er vist i budrunden.' },
];

const key = (c: Card) => `${c.suit}${c.rank}`;

/** Kortet roboten spiller. Makker (Nord) spiller alltid sitt beste når du spiller motspill. */
export async function robotPlay(p: PlayState, seat: Seat, level: DefenderLevel): Promise<Card> {
  const legal = legalCards(p, seat);
  if (legal.length === 1) return legal[0];
  if (seat === p.declarer || seat === dummyOf(p)) {
    if (level === 'sterk') return best(legal, await averages(p, seat, 14));
    return best(legal, await averages({ ...p, shown: undefined }, seat, level === 'lett' ? 4 : 8), level === 'lett' ? 0.8 : 0);
  }
  if (p.plays.length === 0) return robotCard(p, seat);
  if (seat === 'N' && defending(p)) return signalling(p, 'N', legal, 12);
  if (level === 'lett' && Math.random() < 0.3) return legal[Math.floor(Math.random() * legal.length)];
  if (level !== 'sterk') return robotCard(p, seat);
  return best(legal, await averages(p, seat, 10));
}

/** Det beste kortet, eller markeringen når den ikke koster noe. */
async function signalling(p: PlayState, seat: 'N' | 'S', legal: Card[], samples: number): Promise<Card> {
  const avg = await averages(p, seat, samples);
  const pick = best(legal, avg);
  const s = signal(p, seat);
  return s && (avg.get(key(s.card)) ?? 0) >= (avg.get(key(pick)) ?? 0) - 0.05 ? s.card : pick;
}

/** Hintet i motspill: kortet som er best i snitt når man bare ser det Syd ser, og som gir makker riktig markering. */
export async function defenceHint(p: PlayState): Promise<Card> {
  const legal = legalCards(p, 'S');
  if (legal.length === 1) return legal[0];
  return p.plays.length === 0 ? robotCard(p, 'S') : signalling(p, 'S', legal, 16);
}

/** Høyest snitt; ved likhet det laveste kortet. `noise` gir tilfeldige feil på inntil så mange stikk. */
function best(legal: Card[], avg: Map<string, number>, noise = 0): Card {
  const value = new Map(legal.map((c) => [c, (avg.get(key(c)) ?? 0) + (noise ? Math.random() * noise : 0)]));
  return [...legal].sort((a, b) => value.get(b)! - value.get(a)! || a.rank - b.rank)[0];
}

/** Stikk siden får i snitt med hvert kort, over tilfeldige fordelinger av kortene spilleren ikke ser. */
async function averages(p: PlayState, seat: Seat, samples: number): Promise<Map<string, number>> {
  const total = new Map<string, number>();
  const started = Date.now();
  let done = 0;
  const { leader } = tricks(p);
  // Med få kort igjen er det få fordelinger å prøve
  const n = handOf(p, seat).length <= 3 ? Math.min(samples, 8) : samples;
  // På trege mobiler nøyer vi oss med færre fordelinger, så ingen må vente lenge
  for (const deal of sampleHands(p, hiddenFrom(p, seat), n, Math.random)) {
    const ft = await solveBoard(ddsPosition(deal, p.trump, openingLeader(p), p.plays, leader));
    for (let i = 0; i < ft.cards; i++) {
      const suit = (['S', 'H', 'D', 'C'] as Suit[])[ft.suit[i]];
      const ranks = [ft.rank[i], ...Array.from({ length: 13 }, (_, r) => r + 2).filter((r) => ft.equals[i] & (1 << r))];
      for (const r of ranks) total.set(key({ suit, rank: r }), (total.get(key({ suit, rank: r })) ?? 0) + ft.score[i]);
    }
    if (++done >= 4 && Date.now() - started > 1200) break;
  }
  for (const [k, v] of total) total.set(k, v / done);
  return total;
}
