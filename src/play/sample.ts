// Tilfeldige fordelinger av kortene en spiller ikke kan se. Brukes av robotene og av analysen.
import { type Card, type Deal, type Seat, type Suit, SUITS_DESC, handInfo, partnerOf } from '../engine/cards';
import { type PlayState, type Shown, defending, dummyOf, handOf, tricks } from './game';
import { signalReader } from './signals';

/** Hvor ofte vi tar med en hånd som ikke passer med en markering. Makker kan ha hatt andre grunner til å velge kortet. */
const DOUBT = 0.2;

/** Hendene `seat` ikke ser: spillefører ser blindemann, motspillerne ser blindemann etter utspillet. */
export function hiddenFrom(p: PlayState, seat: Seat): Seat[] {
  const dummy = dummyOf(p);
  if (seat === p.declarer || seat === dummy) return seat === 'N' || seat === 'S' ? ['E', 'W'] : ['N', 'S'];
  const others: Seat[] = [partnerOf(seat), p.declarer];
  return p.plays.length ? others : [...others, dummy];
}

const fits = (cards: Card[], k: NonNullable<Shown[Seat]>) => {
  const h = handInfo(cards);
  return h.hp >= k.hpMin && h.hp <= k.hpMax && SUITS_DESC.every((s) => h.len[s] >= k.len[s]);
};

/** Fordelinger der kortene som er spilt er kjent, og vist renons respekteres. Med `p.shown` skal hendene
 *  også passe med det som er vist i budrunden (så langt det lar seg gjøre). I motspill leses markeringene til
 *  makker, altså den av Nord og Syd som er skjult mens den andre ser kortene sine. */
export function sampleHands(p: PlayState, hidden: Seat[], samples: number, random: () => number): Deal[] {
  const left = hidden.map((s) => handOf(p, s));
  const unseen = left.flat();
  const voids = new Map<Seat, Set<Suit>>(hidden.map((s) => [s, new Set()]));
  const t = tricks(p);
  for (const trick of [...t.completed.map((x) => x.cards), ...(t.current.length ? [t.current] : [])]) {
    const led = trick[0].card.suit;
    for (const x of trick) if (x.card.suit !== led) voids.get(x.seat)?.add(led);
  }
  const played = new Map(hidden.map((s) => [s, p.plays.filter((x) => x.seat === s).map((x) => x.card)]));
  const mates = defending(p) ? hidden.filter((s) => s === 'N' || s === 'S') : [];
  const mate = mates.length === 1 ? hidden.indexOf(mates[0]) : -1;
  const misfits = mate >= 0 ? signalReader(p, mates[0]) : null;
  const deals: Deal[] = [];
  for (let k = 0; k < samples; k++) {
    let last: Card[][] = [];
    let legal: Card[][] | null = null;
    let fitting: Card[][] | null = null;
    for (let tries = 0; tries < 200; tries++) {
      const pool = [...unseen];
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      let at = 0;
      last = left.map((h) => pool.slice(at, (at += h.length)));
      if (hidden.some((s, i) => last[i].some((c) => voids.get(s)!.has(c.suit)))) continue;
      legal = last;
      if (p.shown && !hidden.every((s, i) => !p.shown![s] || fits([...played.get(s)!, ...last[i]], p.shown![s]!))) continue;
      fitting = last;
      const wrong = misfits ? misfits(last[mate]) : 0;
      if (!wrong || random() < DOUBT ** wrong) break;
    }
    const deal: Deal = { ...p.deal };
    hidden.forEach((s, i) => (deal[s] = [...played.get(s)!, ...(fitting ?? legal ?? last)[i]]));
    deals.push(deal);
  }
  return deals;
}
