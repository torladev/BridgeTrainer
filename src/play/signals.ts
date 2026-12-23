// Markeringer i motspill: oppmuntring når makker spiller fargen, fordeling når spillefører gjør det.
import { type Card, type Hand, type Seat, SUIT_NAME, type Suit, partnerOf } from '../engine/cards';
import { type PlayState, handOf, tricks } from './game';

type Kind = 'fortsett' | 'bytt' | 'partall' | 'oddetall';
export interface Signal {
  card: Card;
  kind: Kind;
}

/** Det alle ved bordet ser når en motspiller kan markere. */
interface Spot {
  suit: Suit;
  mode: 'oppmuntring' | 'fordeling';
  trump: PlayState['trump'];
  /** Kortet som må slås for å vinne stikket, når makker ikke har det alt. */
  beat: number | null;
  /** Blindemann har alt lagt kortet sitt, så tredjehånd har ingen grunn til å spare en honnør. */
  open: boolean;
}

/** Bare første gang en sidefarge spilles, og aldri når du selv spiller ut. */
function spotFor(p: PlayState, seat: Seat): Spot | null {
  const t = tricks(p);
  if (!t.current.length || seat === p.declarer || seat === partnerOf(p.declarer)) return null;
  const { suit } = t.current[0].card;
  if (suit === p.trump || t.completed.some((x) => x.cards[0].card.suit === suit)) return null;
  if (t.leader !== partnerOf(seat)) return { suit, mode: 'fordeling', trump: p.trump, beat: null, open: false };
  const ruffed = t.current.some((x) => x.card.suit === p.trump);
  const top = t.current.filter((x) => x.card.suit === suit).sort((a, b) => b.card.rank - a.card.rank)[0];
  // Har makker spilt en honnør som vinner, trenger du ikke prøve å ta stikket
  const partnerHasIt = top.seat === t.leader && top.card.rank >= 11;
  return { suit, mode: 'oppmuntring', trump: p.trump, beat: ruffed || partnerHasIt ? null : top.card.rank, open: t.current.some((x) => x.seat === partnerOf(p.declarer)) };
}

/** Småkortene (9 eller lavere) i fargen, lavest først. */
const spots = (hand: Hand, suit: Suit) => hand.filter((c) => c.suit === suit && c.rank <= 9).sort((a, b) => a.rank - b.rank);

function signalFrom(at: Spot, hand: Hand): Signal | null {
  const cards = hand.filter((c) => c.suit === at.suit);
  const small = spots(hand, at.suit);
  if (cards.length < 2 || small.length < 2) return null;
  const top = Math.max(...cards.map((c) => c.rank));
  if (at.mode === 'oppmuntring') {
    if (at.beat !== null && top > at.beat) return null; // tredjehånd prøver å vinne stikket
    const shortRuff = at.trump !== 'N' && cards.length === 2 && hand.some((c) => c.suit === at.trump);
    return top >= 12 || shortRuff ? { card: small[small.length - 1], kind: 'fortsett' } : { card: small[0], kind: 'bytt' };
  }
  if (cards.length % 2) return { card: small[0], kind: 'oddetall' };
  return { card: cards.length === 2 ? small[small.length - 1] : small[1], kind: 'partall' };
}

/** Markeringen motspilleren `seat` skal gi nå, eller null når det ikke er noe å markere. */
export function signal(p: PlayState, seat: Seat): Signal | null {
  const at = spotFor(p, seat);
  return at && signalFrom(at, handOf(p, seat));
}

/** Hva et høyt og et lavt småkort sier nå, uten å røpe hvilket som passer til hånden. */
export function signalChoice(p: PlayState, seat: Seat): string | null {
  const s = signal(p, seat);
  if (!s) return null;
  return s.kind === 'fortsett' || s.kind === 'bytt' ? 'Høyt: fortsett · Lavt: bytt farge' : 'Høyt: partall · Lavt: oddetall';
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

const isLow = (k: Kind) => k === 'bytt' || k === 'oddetall';

/** Hva makker leser av småkortet du la som nr. `index`, enten du mente det eller ikke. */
export function readAt(p: PlayState, index: number): Signal | null {
  const { seat, card } = p.plays[index];
  const before = { ...p, plays: p.plays.slice(0, index) };
  const s = signal(before, seat);
  if (!s || card.suit !== s.card.suit || card.rank > 9) return null;
  const low = spots(handOf(before, seat), card.suit)[0].rank === card.rank;
  const attitude = s.kind === 'fortsett' || s.kind === 'bytt';
  return { card, kind: attitude ? (low ? 'bytt' : 'fortsett') : low ? 'oddetall' : 'partall' };
}

export interface MissedSignal {
  index: number;
  card: Card;
  /** Det kortet sa til makker. */
  read: Signal;
  /** Det hånden tilsa. */
  signal: Signal;
}

/** Stikk der småkortet fra `seat` sa noe annet enn hånden tilsa, og hvor mange markeringer det var i alt. */
export function signalReview(p: PlayState, seat: Seat): { total: number; missed: MissedSignal[] } {
  let total = 0;
  const missed: MissedSignal[] = [];
  p.plays.forEach((x, index) => {
    const read = x.seat === seat ? readAt(p, index) : null;
    if (!read) return;
    total++;
    const s = signal({ ...p, plays: p.plays.slice(0, index) }, seat)!;
    if (s.kind !== read.kind) missed.push({ index, card: x.card, read, signal: s });
  });
  return { total, missed };
}

/** Teller hvor mange av småkortene til `seat` som ikke passer med markeringsavtalen, gitt kortene `seat` har igjen.
 *  Brukes når makker tenker seg fram til hvilke hender kortene kan komme fra. */
export function signalReader(p: PlayState, seat: Seat): (left: Hand) => number {
  const seen: { at: Spot; card: Card; since: Card[] }[] = [];
  const own = p.plays.filter((x) => x.seat === seat).map((x) => x.card);
  let nth = 0;
  p.plays.forEach((x, index) => {
    if (x.seat !== seat) return;
    const since = own.slice(nth++);
    if (x.card.rank > 9) return;
    const at = spotFor({ ...p, plays: p.plays.slice(0, index) }, seat);
    if (at && at.suit === x.card.suit) seen.push({ at, card: x.card, since });
  });
  return (left) =>
    seen.filter(({ at, card, since }) => {
      const hand = [...left, ...since];
      // Med en honnør som slår stikket ville tredjehånd ha lagt den
      const top = Math.max(...hand.filter((c) => c.suit === at.suit).map((c) => c.rank));
      if (at.open && at.beat !== null && card.rank < at.beat && top > at.beat && top >= 11) return true;
      const s = signalFrom(at, hand);
      return s && isLow(s.kind) !== (spots(hand, at.suit)[0].rank === card.rank);
    }).length;
}
