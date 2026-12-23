// Markeringer i motspill: oppmuntring når makker spiller fargen, fordeling når spillefører gjør det.
import { type Card, type Seat, SUIT_NAME, partnerOf } from '../engine/cards';
import { type PlayState, handOf, tricks } from './game';

export interface Signal {
  card: Card;
  kind: 'fortsett' | 'bytt' | 'partall' | 'oddetall';
}

/** Markeringen motspilleren `seat` skal gi nå, eller null når det ikke er noe å markere.
 *  Bare småkort (9 eller lavere) brukes, og bare første gang fargen spilles. */
export function signal(p: PlayState, seat: Seat): Signal | null {
  const t = tricks(p);
  if (!t.current.length || seat === p.declarer || seat === partnerOf(p.declarer)) return null;
  const { suit } = t.current[0].card;
  if (t.completed.some((x) => x.cards[0].card.suit === suit)) return null;
  if (suit === p.trump) return null;
  const cards = handOf(p, seat).filter((c) => c.suit === suit).sort((a, b) => a.rank - b.rank);
  const small = cards.filter((c) => c.rank <= 9);
  if (cards.length < 2 || small.length < 2) return null;
  if (t.leader === partnerOf(seat)) {
    const shortRuff = p.trump !== 'N' && cards.length === 2 && handOf(p, seat).some((c) => c.suit === p.trump);
    const likes = cards[cards.length - 1].rank >= 12 || shortRuff;
    return likes ? { card: small[small.length - 1], kind: 'fortsett' } : { card: small[0], kind: 'bytt' };
  }
  if (cards.length % 2) return { card: small[0], kind: 'oddetall' };
  return { card: cards.length === 2 ? small[small.length - 1] : small[1], kind: 'partall' };
}

export const signalText = (s: Signal) =>
  s.kind === 'fortsett' ? `høyt kort: fortsett gjerne med ${SUIT_NAME[s.card.suit]}`
  : s.kind === 'bytt' ? 'lavt kort: prøv heller en annen farge'
  : s.kind === 'partall' ? `viser et partall ${SUIT_NAME[s.card.suit]}`
  : `viser et oddetall ${SUIT_NAME[s.card.suit]}`;

/** Markeringen som faktisk ble gitt med kort nr. `index`, hvis kortet var en markering. */
export function signalAt(p: PlayState, index: number): Signal | null {
  const x = p.plays[index];
  const s = signal({ ...p, plays: p.plays.slice(0, index) }, x.seat);
  return s && s.card.suit === x.card.suit && s.card.rank === x.card.rank ? s : null;
}

/** Stikk der `seat` la et annet småkort enn markeringen tilsa. */
export function missedSignals(p: PlayState, seat: Seat): { index: number; card: Card; signal: Signal }[] {
  return p.plays.flatMap((x, index) => {
    if (x.seat !== seat || x.card.rank > 9) return [];
    const s = signal({ ...p, plays: p.plays.slice(0, index) }, seat);
    return s && x.card.suit === s.card.suit && x.card.rank !== s.card.rank ? [{ index, card: x.card, signal: s }] : [];
  });
}
