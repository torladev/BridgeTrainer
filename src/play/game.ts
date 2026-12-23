// Kortspillet: stikk, lovlige kort og robotenes motspill.
// Motspillerne ser bare sin egen hånd, blindemann og kortene som er spilt – de jukser ikke.
import { type Card, type Deal, type Seat, type Strain, type Suit, SUITS_DESC, nextSeat, partnerOf } from '../engine/cards';
import { type PlayedCard, sameCard } from './pbn';

/** Hva spillerne har vist i budrunden: poeng og minste lengde i fargene. */
export type Shown = Partial<Record<Seat, { hpMin: number; hpMax: number; len: Record<Suit, number> }>>;

export interface PlayState {
  deal: Deal;
  trump: Strain;
  declarer: Seat;
  plays: PlayedCard[];
  /** Kjent fra budrunden. Robotene og analysen bruker det når de gjetter på skjulte kort. */
  shown?: Shown;
}

/** Spiller Nord/Syd motspill? */
export const defending = (p: PlayState) => p.declarer === 'E' || p.declarer === 'W';
/** Hender du spiller kortene fra: begge når dere har kontrakten, bare Syd i motspill. */
export const isMine = (p: PlayState, seat: Seat) => seat === 'S' || (seat === 'N' && !defending(p));

export const dummyOf = (p: PlayState) => partnerOf(p.declarer);
export const openingLeader = (p: PlayState) => nextSeat(p.declarer);

export function trickWinner(trick: PlayedCard[], trump: Strain): Seat {
  let best = trick[0];
  for (const c of trick.slice(1)) {
    const b = best.card;
    if ((c.card.suit === b.suit && c.card.rank > b.rank) || (c.card.suit === trump && b.suit !== trump)) best = c;
  }
  return best.seat;
}

export interface Tricks {
  completed: { cards: PlayedCard[]; winner: Seat }[];
  current: PlayedCard[];
  leader: Seat; // utspiller i gjeldende stikk
}

export function tricks(p: PlayState): Tricks {
  const completed: Tricks['completed'] = [];
  let leader = openingLeader(p);
  let i = 0;
  for (; i + 4 <= p.plays.length; i += 4) {
    const cards = p.plays.slice(i, i + 4);
    const winner = trickWinner(cards, p.trump);
    completed.push({ cards, winner });
    leader = winner;
  }
  return { completed, current: p.plays.slice(i), leader };
}

export function toPlay(p: PlayState): Seat {
  const t = tricks(p);
  return nextSeat(t.leader, t.current.length);
}

export const isOver = (p: PlayState) => p.plays.length === 52;
export const nsTricks = (p: PlayState) => tricks(p).completed.filter((t) => t.winner === 'N' || t.winner === 'S').length;

export function handOf(p: PlayState, seat: Seat): Card[] {
  return p.deal[seat].filter((c) => !p.plays.some((x) => x.seat === seat && sameCard(x.card, c)));
}

export function legalCards(p: PlayState, seat: Seat): Card[] {
  const hand = handOf(p, seat);
  const t = tricks(p);
  if (!t.current.length) return hand;
  const suit = t.current[0].card.suit;
  const follow = hand.filter((c) => c.suit === suit);
  return follow.length ? follow : hand;
}

// ---------- Robotenes motspill ----------
const bySuit = (cards: Card[], s: Suit) => cards.filter((c) => c.suit === s).sort((a, b) => b.rank - a.rank);
const lowest = (cards: Card[]) => [...cards].sort((a, b) => a.rank - b.rank)[0];

/** Er kortet det høyeste som er igjen i fargen (sett fra spilleren: egne kort og spilte kort er kjent)? */
function isMaster(p: PlayState, seat: Seat, c: Card): boolean {
  const own = handOf(p, seat);
  for (let r = c.rank + 1; r <= 14; r++) {
    const played = p.plays.some((x) => x.card.suit === c.suit && x.card.rank === r);
    const mine = own.some((x) => x.suit === c.suit && x.rank === r);
    if (!played && !mine) return false;
  }
  return true;
}

/** Topp i sekvens (EK, KD, DKn, Kn10, 109) eller null. */
function sequenceTop(cards: Card[]): Card | null {
  if (cards.length >= 2 && cards[0].rank >= 10 && cards[0].rank - cards[1].rank === 1) return cards[0];
  return null;
}

/** Har makker vist en lang farge i budrunden, er den som regel det beste utspillet. */
function partnerSuitLead(p: PlayState, seat: Seat): { card: Card; reason: string } | null {
  const len = p.shown?.[partnerOf(seat)]?.len;
  if (!len) return null;
  const s = SUITS_DESC.filter((x) => x !== p.trump && len[x] >= 5).sort((a, b) => len[b] - len[a])[0];
  const cs = s ? bySuit(handOf(p, seat), s) : [];
  if (!cs.length) return null;
  const why = 'Makker har meldt fargen, så der har dere trolig stikk å hente.';
  if (cs.length <= 2) return { card: cs[0], reason: `${why} Med ett eller to kort spiller du ut det høyeste.` };
  const seq = sequenceTop(cs);
  if (seq) return { card: seq, reason: `${why} Med en sekvens spiller du ut det øverste kortet.` };
  if (p.trump !== 'N' && cs[0].rank === 14) return { card: cs[0], reason: `${why} Mot trumf spiller du ut esset, ikke et lavt kort fra esset.` };
  return { card: cs[cs.length - 1], reason: `${why} Med tre eller flere kort spiller du ut et lavt kort.` };
}

/** Standardutspill med begrunnelse (det samme robotene bruker). */
export function leadAdvice(p: PlayState, seat: Seat): { card: Card; reason: string } {
  const hand = handOf(p, seat);
  const suits = SUITS_DESC.filter((s) => bySuit(hand, s).length);
  const hp = (s: Suit) => bySuit(hand, s).reduce((a, c) => a + Math.max(0, c.rank - 10), 0);
  const name = (s: Suit) => ({ S: 'spar', H: 'hjerter', D: 'ruter', C: 'kløver' })[s];
  const fourthBest = (cs: Card[]) => (cs.length >= 4 ? cs[3] : cs.length === 2 ? cs[0] : cs[cs.length - 1]);
  const fourthText = (cs: Card[]) =>
    cs.length >= 4 ? 'fjerde høyeste' : cs.length === 2 ? 'høyeste fra to kort' : 'lavt fra tre kort';
  if (p.trump === 'N') {
    const bid = partnerSuitLead(p, seat);
    if (bid) return bid;
    const s = [...suits].sort((a, b) => bySuit(hand, b).length - bySuit(hand, a).length || hp(b) - hp(a))[0];
    const cs = bySuit(hand, s);
    const seq = sequenceTop(cs);
    if (seq) return { card: seq, reason: `Mot grand spiller du ut din lengste farge (${name(s)}). Med en sekvens spiller du ut det øverste kortet.` };
    return { card: fourthBest(cs), reason: `Mot grand spiller du ut din lengste farge (${name(s)}), ${fourthText(cs)}. Målet er å godspille fargen.` };
  }
  const side = suits.filter((s) => s !== p.trump);
  const bid = partnerSuitLead(p, seat);
  if (bid) return bid;
  for (const s of side) {
    const cs = bySuit(hand, s);
    if (cs.length >= 2 && cs[0].rank === 14 && cs[1].rank === 13)
      return { card: cs[0], reason: `Med E K i ${name(s)} spiller du ut esset: du får se blindemann og beholder kontrollen.` };
  }
  for (const s of side) {
    const seq = sequenceTop(bySuit(hand, s));
    if (seq && seq.rank <= 13) return { card: seq, reason: `Topp av sekvens i ${name(s)} er et trygt utspill som kan godspille stikk.` };
  }
  const trumps = bySuit(hand, p.trump as Suit).length;
  for (const s of side)
    if (bySuit(hand, s).length === 1 && trumps > 0 && trumps < 4)
      return { card: bySuit(hand, s)[0], reason: `En singelton i ${name(s)} kan gi deg et stikk på å trumfe senere.` };
  for (const s of side)
    if (bySuit(hand, s).length === 2 && bySuit(hand, s)[0].rank < 13)
      return { card: bySuit(hand, s)[0], reason: `Høyeste fra en dobbelton i ${name(s)}. Kanskje får du trumfet den tredje runden.` };
  const noAce = side.filter((s) => bySuit(hand, s)[0].rank !== 14).sort((a, b) => bySuit(hand, b).length - bySuit(hand, a).length);
  if (noAce.length) {
    const cs = bySuit(hand, noAce[0]);
    return { card: fourthBest(cs), reason: `${name(noAce[0])[0].toUpperCase() + name(noAce[0]).slice(1)}, ${fourthText(cs)}. Mot trumf spiller du ikke ut fra en farge med esset uten kongen.` };
  }
  if (trumps) return { card: lowest(bySuit(hand, p.trump as Suit)), reason: 'Alle sidefargene har ess, så et lite trumfkort er det tryggeste utspillet.' };
  return { card: bySuit(hand, side[0])[0], reason: 'Et trygt utspill.' };
}

function openingLead(p: PlayState, seat: Seat): Card {
  return leadAdvice(p, seat).card;
}

function lead(p: PlayState, seat: Seat): Card {
  const hand = handOf(p, seat);
  const dummy = handOf(p, dummyOf(p));
  const partner = partnerOf(seat);
  const trumpSuit = p.trump === 'N' ? null : (p.trump as Suit);
  // 1. Ta sikre stikk i sidefarger (ikke hvis blindemann kan trumfe)
  for (const s of SUITS_DESC) {
    if (s === trumpSuit) continue;
    const cs = bySuit(hand, s);
    const dummyCanRuff = trumpSuit && !bySuit(dummy, s).length && bySuit(dummy, trumpSuit).length;
    if (cs.length && isMaster(p, seat, cs[0]) && !dummyCanRuff) return cs[0];
  }
  // 2. Returner makkers farge
  const t = tricks(p);
  const partnerLed = t.completed.find((x) => x.cards[0].seat === partner)?.cards[0].card.suit;
  if (partnerLed && partnerLed !== trumpSuit) {
    const cs = bySuit(hand, partnerLed);
    if (cs.length) return cs.length <= 2 ? cs[0] : cs[cs.length - 1];
  }
  // 3. Spill gjennom svakhet hos blindemann
  const weak = SUITS_DESC.filter((s) => s !== trumpSuit && bySuit(hand, s).length && !bySuit(dummy, s).some((c) => c.rank >= 12));
  weak.sort((a, b) => bySuit(hand, b).length - bySuit(hand, a).length);
  if (weak.length) {
    const cs = bySuit(hand, weak[0]);
    return sequenceTop(cs) ?? cs[cs.length - 1];
  }
  // 4. Trumf hvis blindemann har korte farger
  if (trumpSuit && bySuit(hand, trumpSuit).length) {
    const dummyShort = SUITS_DESC.some((s) => s !== trumpSuit && bySuit(dummy, s).length <= 1);
    if (dummyShort) return lowest(bySuit(hand, trumpSuit));
  }
  const side = SUITS_DESC.filter((s) => s !== trumpSuit && bySuit(hand, s).length);
  if (side.length) return lowest(bySuit(hand, side.sort((a, b) => bySuit(hand, b).length - bySuit(hand, a).length)[0]));
  return lowest(hand);
}

function follow(p: PlayState, seat: Seat): Card {
  const t = tricks(p);
  const legal = legalCards(p, seat);
  const ledSuit = t.current[0].card.suit;
  const trumpSuit = p.trump === 'N' ? null : (p.trump as Suit);
  const winSeat = trickWinner(t.current, p.trump);
  const win = t.current.find((x) => x.seat === winSeat)!.card;
  const partnerWinning = winSeat === partnerOf(seat);
  const pos = t.current.length; // 1 = annenhånd, 2 = tredjehånd, 3 = fjerdehånd
  const beats = (c: Card) => (c.suit === win.suit && c.rank > win.rank) || (c.suit === trumpSuit && win.suit !== trumpSuit);
  const fourth = nextSeat(seat);
  const dummy = dummyOf(p);

  if (legal[0].suit === ledSuit) {
    const cs = [...legal].sort((a, b) => a.rank - b.rank);
    if (partnerWinning) {
      // Makker vinner: legg lavt, med mindre blindemann sitter sist og kan slå makkers kort
      if (pos === 2 && fourth === dummy) {
        const dTop = bySuit(handOf(p, dummy), ledSuit)[0];
        if (dTop && dTop.rank > win.rank && win.suit === ledSuit) {
          const over = cs.find((c) => c.rank > dTop.rank);
          if (over) return over;
        }
      }
      return cs[0];
    }
    const winners = cs.filter(beats);
    if (!winners.length) return cs[0];
    if (pos === 1) {
      // Annenhånd lavt, men dekk en honnør med en honnør
      if (win.rank >= 10 && winners[0].rank <= 13 && t.current[0].card.rank >= 10) return winners[0];
      if (winners[0].rank === 14 && isMaster(p, seat, winners[0]) && fourth !== dummy) return cs[0];
      return cs[0];
    }
    if (pos === 2) {
      // Tredjehånd høyt: nok til å slå blindemann hvis den sitter sist
      let need = win.rank;
      if (fourth === dummy) {
        const dTop = bySuit(handOf(p, dummy), ledSuit)[0];
        if (dTop && dTop.rank > need) need = dTop.rank;
      }
      const enough = winners.find((c) => c.rank > need);
      if (enough) {
        // laveste kort i sekvens med det
        let pick = enough;
        for (const c of cs) if (c.rank < pick.rank && c.rank > need && cs.some((x) => x.rank === c.rank + 1)) pick = c;
        return pick;
      }
      return winners[winners.length - 1];
    }
    return winners[0]; // fjerdehånd: så billig som mulig
  }
  // Renons i fargen: trumf eller kast
  const trumps = trumpSuit ? legal.filter((c) => c.suit === trumpSuit).sort((a, b) => a.rank - b.rank) : [];
  if (trumps.length && !partnerWinning) {
    const ruff = trumps.find(beats);
    if (ruff) return ruff;
  }
  const discards = legal.filter((c) => c.suit !== trumpSuit);
  const pool = discards.length ? discards : legal;
  const suits = SUITS_DESC.filter((s) => pool.some((c) => c.suit === s));
  suits.sort((a, b) => {
    const ma = bySuit(pool, a).some((c) => isMaster(p, seat, c)) ? 1 : 0;
    const mb = bySuit(pool, b).some((c) => isMaster(p, seat, c)) ? 1 : 0;
    return ma - mb || bySuit(pool, b).length - bySuit(pool, a).length;
  });
  return lowest(bySuit(pool, suits[0]));
}

/** Robotens kort for en motspiller. */
export function robotCard(p: PlayState, seat: Seat): Card {
  const t = tricks(p);
  if (!t.current.length) return p.plays.length === 0 ? openingLead(p, seat) : lead(p, seat);
  return follow(p, seat);
}

/** Står resten uansett hva som spilles? Det gjelder når en side skal spille ut til et nytt stikk, den andre siden
 *  ikke har trumf igjen, og hvert kort utspillersiden har er høyere enn alle kortene den andre har i samme farge. */
export function restStands(p: PlayState): boolean {
  if (isOver(p)) return false;
  const t = tricks(p);
  if (t.current.length) return false;
  const [mine, theirs]: Seat[][] = t.leader === 'N' || t.leader === 'S' ? [['N', 'S'], ['E', 'W']] : [['E', 'W'], ['N', 'S']];
  const other = theirs.flatMap((s) => handOf(p, s));
  if (p.trump !== 'N' && other.some((c) => c.suit === p.trump)) return false;
  const top: Partial<Record<string, number>> = {};
  for (const c of other) top[c.suit] = Math.max(top[c.suit] ?? 0, c.rank);
  return mine.flatMap((s) => handOf(p, s)).every((c) => c.rank > (top[c.suit] ?? 0));
}

/** Spiller ut resten av kortene (brukes når resten står): høyeste kort ut, laveste kort ellers. */
export function playOutRest(p: PlayState): PlayState {
  const q: PlayState = { ...p, plays: [...p.plays] };
  while (!isOver(q)) {
    const seat = toPlay(q);
    const legal = [...legalCards(q, seat)].sort((a, b) => b.rank - a.rank);
    q.plays.push({ seat, card: tricks(q).current.length ? legal[legal.length - 1] : legal[0] });
  }
  return q;
}
