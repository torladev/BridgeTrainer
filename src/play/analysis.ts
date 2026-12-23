// Analyse med DDS: beste kontrakt, kort som kostet stikk, hint – og en enkel plan før spillet.
import { type Card, type Deal, type Seat, type Strain, type Suit, SUITS_DESC, SUIT_NAME, SUIT_SYMBOL, partnerOf, rankLabel } from '../engine/cards';
import { DDS_SEAT, DDS_STRAIN, DDS_SUITS, cardPbn, dealPbn, ddsPosition } from './pbn';
import { analysePlay, ddTable, solveBoard } from './dds';
import { type PlayState, type Shown, defending, handOf, isMine, isOver, legalCards, nsTricks, openingLeader, toPlay, tricks } from './game';
import { hiddenFrom, sampleHands } from './sample';
import type { PlayedCard } from './pbn';

export const cardText = (c: Card) => `${SUIT_SYMBOL[c.suit]}${rankLabel(c.rank)}`;

// ---------- Beste kontrakt ----------
export interface StrainResult {
  strain: Strain;
  tricks: number;
  declarer: Seat;
}

function score(strain: Strain, level: number, tricks: number): number {
  if (tricks < level + 6) return -50 * (level + 6 - tricks);
  const per = strain === 'N' || strain === 'H' || strain === 'S' ? 30 : 20;
  const bid = per * level + (strain === 'N' ? 10 : 0);
  const over = per * (tricks - level - 6);
  const bonus = (bid >= 100 ? 300 : 50) + (level === 6 ? 500 : level === 7 ? 1000 : 0);
  return bid + over + bonus;
}

export interface BestContract {
  results: StrainResult[];
  /** Stikk for Øst/Vest i hver farge. */
  theirs: StrainResult[];
  /** Farger der Nord/Syd har minst åtte kort sammen. */
  fits: Strain[];
  best: { call: string; tricks: number; declarer: Seat; score: number } | null;
}

/** DD-tabell for Nord/Syd og den kontrakten som gir best resultat (uten sone). */
export async function bestContract(deal: Deal): Promise<BestContract> {
  const t = await ddTable(dealPbn(deal));
  const strains: Strain[] = ['N', 'S', 'H', 'D', 'C'];
  const side = (a: Seat, b: Seat): StrainResult[] => strains.map((s) => {
    const row = t.resTable[DDS_STRAIN[s]];
    return { strain: s, tricks: Math.max(row[DDS_SEAT[a]], row[DDS_SEAT[b]]), declarer: row[DDS_SEAT[a]] >= row[DDS_SEAT[b]] ? a : b };
  });
  const results = side('N', 'S');
  // Bare kontrakter dere realistisk melder: grand, eller en farge med minst 8 kort sammen
  const fit = (s: Strain) => s === 'N' || deal.N.filter((c) => c.suit === s).length + deal.S.filter((c) => c.suit === s).length >= 8;
  return { results, theirs: side('E', 'W'), fits: strains.filter((s) => s !== 'N' && fit(s)), best: pickBest(results.filter((r) => fit(r.strain))) };
}

/** Poeng for kontrakten med et gitt antall stikk (uten sone). */
export function contractScore(strain: Strain, level: number, tricks: number, doubled: '' | 'X' | 'XX' = ''): number {
  if (!doubled) return score(strain, level, tricks);
  const mul = doubled === 'X' ? 1 : 2;
  const down = level + 6 - tricks;
  if (down > 0) return -mul * (down === 1 ? 100 : down === 2 ? 300 : 300 + 200 * (down - 2));
  const bid = ((strain === 'C' || strain === 'D' ? 20 : 30) * level + (strain === 'N' ? 10 : 0)) * 2 * mul;
  return bid + (bid >= 100 ? 300 : 50) + (level === 6 ? 500 : level === 7 ? 1000 : 0) + 50 * mul - down * 100 * mul;
}

/** Velger kontrakten som gir flest poeng (uten sone). Nivået er det dere ville meldt:
 *  utgang eller slem når det står, ellers så høyt som stikkene tillater. */
export function pickBest(results: StrainResult[]): BestContract['best'] {
  const gameLevel = (s: Strain) => (s === 'N' ? 3 : s === 'H' || s === 'S' ? 4 : 5);
  let best: BestContract['best'] = null;
  for (const r of results) {
    const max = r.tricks - 6;
    if (max < 1) continue;
    const level = max >= 6 ? max : max >= gameLevel(r.strain) ? gameLevel(r.strain) : max;
    const sc = score(r.strain, level, r.tricks);
    if (!best || sc > best.score) best = { call: `${level}${r.strain}`, tricks: r.tricks, declarer: r.declarer, score: sc };
  }
  return best;
}



// ---------- Plan før spillet ----------
/** Vinnere og tapere, slik du teller dem før du spiller første kort. */
export function planSummary(deal: Deal, trump: Strain, declarer: Seat, level: number): string {
  const need = level + 6;
  const d = deal[declarer];
  const m = deal[partnerOf(declarer)];
  const of = (h: Card[], s: Suit) => h.filter((c) => c.suit === s).sort((a, b) => b.rank - a.rank);
  if (trump === 'N') {
    let top = 0;
    const parts: string[] = [];
    for (const s of SUITS_DESC) {
      const both = [...of(d, s), ...of(m, s)].map((c) => c.rank).sort((a, b) => b - a);
      let k = 0;
      for (let r = 14; r >= 2 && both.includes(r); r--) k++;
      k = Math.min(k, Math.max(of(d, s).length, of(m, s).length));
      if (k) parts.push(`${k} i ${SUIT_NAME[s]}`);
      top += k;
    }
    const gap = need - top;
    return `Du hadde ${top} sikre stikk (${parts.join(', ') || 'ingen'}) og trengte ${need}.` +
      (gap > 0 ? ` Du måtte godspille ${gap} stikk til – helst i den lengste fargen.` : ' Nok til å ta dem med en gang.');
  }
  // Trumfkontrakt: tapere i hånden med flest trumf
  const ts = trump as Suit;
  const [long, short] = of(d, ts).length >= of(m, ts).length ? [d, m] : [m, d];
  let losers = 0;
  let ruffs = 0;
  const parts: string[] = [];
  for (const s of SUITS_DESC) {
    const cs = of(long, s);
    const partnerTop = of(short, s).map((c) => c.rank);
    const n = Math.min(cs.length, 3);
    const shortLen = of(short, s).length;
    let l = 0;
    let ruffable = 0;
    for (let i = 0; i < n; i++) {
      const needed = 14 - i; // ess, konge, dame
      if (!cs.slice(0, n).some((c) => c.rank === needed) && !partnerTop.includes(needed)) {
        l++;
        // Bare tapere på plasser der den korte hånden er renons, kan trumfes
        if (s !== ts && i >= shortLen) ruffable++;
      }
    }
    ruffs += ruffable;
    if (l) parts.push(`${l} i ${SUIT_NAME[s]}`);
    losers += l;
  }
  ruffs = Math.min(ruffs, of(short, ts).length);
  const allowed = 13 - need;
  const net = Math.max(0, losers - ruffs);
  return `Du hadde ${losers} tapere i hånden med flest trumf (${parts.join(', ') || 'ingen'}) og kunne tåle ${allowed}.` +
    (ruffs ? ` ${ruffs} av dem kunne trumfes på den korte trumfhånden – da gjenstår ${net}.` : '') +
    (net > allowed ? ' Du måtte finne flere stikk, for eksempel ved å godspille en farge.' : '');
}

// ---------- Kort som kostet stikk ----------
export interface PlayNote {
  index: number;
  seat: Seat;
  card: Card;
  /** Stikk NS tar med beste spill før og etter kortet. */
  before: number;
  after: number;
  best: Card[];
  /** Sammenligning over tilfeldige fordelinger av motspillernes kort (det spillefører ikke ser). */
  mc?: SampleResult;
  /** Fortsettelsene med perfekt spill: med kortet du spilte, og med det bedre kortet. */
  lines?: { yours: Line; better: Line };
  /** Gjenkjent feiltype. */
  pattern?: { kind: 'entry'; stranded: Card; hand: Seat };
}

export interface SampleResult {
  n: number;
  /** Fordelinger der kortet ditt ga færre / like mange / flere stikk enn det beste kortet. */
  worse: number;
  same: number;
  better: number;
  avgYours: number;
  avgBest: number;
}

/** Kortet var rimelig: like godt eller bedre i snitt over fordelingene spillefører ikke kan se. */
export const unlucky = (n: PlayNote) => !!n.mc && n.mc.avgYours >= n.mc.avgBest - 0.15;

export interface PlayAnalysis {
  /** Sikrere spill funnet over tilfeldige fordelinger (regnes etter resten av analysen). */
  safer?: SaferPlay[];
  start: number; // stikk NS kunne ta med beste spill fra start
  after: number[]; // etter hvert kort
  notes: PlayNote[]; // feil (NS) og gaver (motspill)
}

function expand(ft: { suit: number[]; rank: number[]; equals: number[]; score: number[]; cards: number }) {
  const out: { card: Card; score: number }[] = [];
  for (let i = 0; i < ft.cards; i++) {
    const suit = DDS_SUITS[ft.suit[i]];
    out.push({ card: { suit, rank: ft.rank[i] }, score: ft.score[i] });
    for (let r = 2; r <= 14; r++) if (ft.equals[i] & (1 << r)) out.push({ card: { suit, rank: r }, score: ft.score[i] });
  }
  return out;
}

/** Beste kort for den som er i tur (brukes til hint og «spill resten»). */
export async function bestCards(p: PlayState): Promise<Card[]> {
  const t = tricks(p);
  const ft = await solveBoard(ddsPosition(p.deal, p.trump, openingLeader(p), p.plays, t.leader));
  const all = expand(ft);
  const top = Math.max(...all.map((x) => x.score));
  return all.filter((x) => x.score === top).map((x) => x.card).sort((a, b) => b.rank - a.rank);
}

export interface Line {
  plays: PlayedCard[]; // kortene fra og med det valgte kortet
  ns: number; // stikk NS får totalt med denne fortsettelsen
}

/** Spiller resten av spillet med perfekt spill fra alle, etter at `first` er spilt i posisjonen før kort nr. `upto`. */
export async function bestLine(p: PlayState, upto: number, first: Card): Promise<Line> {
  const q: PlayState = { ...p, plays: p.plays.slice(0, upto) };
  q.plays.push({ seat: toPlay(q), card: first });
  while (!isOver(q)) {
    const seat = toPlay(q);
    const cs = await bestCards(q);
    q.plays.push({ seat, card: cs[cs.length - 1] }); // laveste av de beste kortene
  }
  return { plays: q.plays.slice(upto), ns: nsTricks(q) };
}

/** Stikk NS tar totalt med perfekt spill fra posisjonen (inkludert stikk som allerede er vunnet). */
export async function ddTotal(p: PlayState): Promise<number> {
  const t = tricks(p);
  const ft = await solveBoard(ddsPosition(p.deal, p.trump, openingLeader(p), p.plays, t.leader));
  const seat = toPlay(p);
  const best = Math.max(...ft.score.slice(0, ft.cards));
  const future = seat === 'N' || seat === 'S' ? best : 13 - t.completed.length - best;
  return nsTricks(p) + future;
}

/** Hvor mange stikk motspillet (side i tur) tar med hvert mulig kort. */
export async function cardScores(p: PlayState): Promise<{ card: Card; score: number }[]> {
  const ft = await solveBoard(ddsPosition(p.deal, p.trump, openingLeader(p), p.plays, tricks(p).leader));
  return expand(ft);
}

/** Enkel seedbar tilfeldighet, så analysen gir samme svar hver gang. */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Tilfeldige fordelinger av kortene du ikke ser før kort nr. `index` (Øst/Vest når dere har kontrakten,
 *  makker og spillefører i motspill). Fast startverdi gir samme svar hver gang. */
export function sampleDeals(p: PlayState, index: number, samples = 20) {
  const sub: PlayState = { ...p, plays: p.plays.slice(0, index) };
  const hidden: Seat[] = defending(p) ? hiddenFrom(sub, 'S') : ['E', 'W'];
  return { sub, deals: sampleHands(sub, hidden, samples, seeded(index * 7919 + 17)) };
}

/** Sammenligner kortet du spilte med det beste kortet over tilfeldige fordelinger av Øst/Vests ukjente kort. */
export async function compareOverLayouts(p: PlayState, index: number, yours: Card, best: Card, samples = 20): Promise<SampleResult> {
  const { sub, deals } = sampleDeals(p, index, samples);
  const seat = p.plays[index].seat;
  const res: SampleResult = { n: 0, worse: 0, same: 0, better: 0, avgYours: 0, avgBest: 0 };
  for (const deal of deals) {
    const a = await ddTotal({ ...sub, deal, plays: [...sub.plays, { seat, card: yours }] });
    const b = await ddTotal({ ...sub, deal, plays: [...sub.plays, { seat, card: best }] });
    res.n++;
    res.avgYours += a;
    res.avgBest += b;
    if (a < b) res.worse++;
    else if (a > b) res.better++;
    else res.same++;
  }
  res.avgYours /= res.n;
  res.avgBest /= res.n;
  return res;
}

export interface SaferPlay {
  index: number;
  seat: Seat;
  card: Card;
  alt: Card;
  n: number;
  /** Fordelinger der alternativet ga flere / færre stikk enn kortet du spilte. */
  better: number;
  worse: number;
  gain: number; // gjennomsnittlig gevinst i stikk
  /** Aldri dårligere og noen ganger bedre i fordelingene vi prøvde. */
  guaranteed: boolean;
}

const ckey = (c: Card) => `${c.suit}${c.rank}`;

/** Stikkene siden i tur tar med hvert lovlige kort, i hver av fordelingene du ikke kan skille fra hverandre. */
async function layoutScores(p: PlayState, index: number, samples: number): Promise<Map<string, number[]>> {
  const { sub, deals } = sampleDeals(p, index, samples);
  const scores = new Map<string, number[]>();
  for (const deal of deals) {
    const ft = await solveBoard(ddsPosition(deal, p.trump, openingLeader(p), sub.plays, tricks(sub).leader));
    for (const x of expand(ft)) {
      const k = ckey(x.card);
      if (!scores.has(k)) scores.set(k, []);
      scores.get(k)!.push(x.score);
    }
  }
  return scores;
}

export interface CardAverage {
  card: Card;
  /** Stikk siden får i snitt fra her. */
  avg: number;
}

/** De lovlige kortene i stillingen, best først, målt over de samme fordelingene som analysen bruker. */
export async function cardAverages(p: PlayState, samples = 20): Promise<CardAverage[]> {
  const scores = await layoutScores(p, p.plays.length, samples);
  return legalCards(p, toPlay(p))
    .map((card) => {
      const v = scores.get(ckey(card)) ?? [0];
      return { card, avg: v.reduce((a, b) => a + b, 0) / v.length };
    })
    .sort((a, b) => b.avg - a.avg || a.card.rank - b.card.rank);
}

/** Leter etter kort som ville gitt flere stikk uansett fordeling (sikkerhetsspill), eller klart bedre sjanser.
 *  For hver beslutning hos Nord/Syd regnes alle lovlige kort i 20 tilfeldige fordelinger med ett DDS-kall per fordeling. */
export async function findSaferPlays(p: PlayState, samples = 20): Promise<SaferPlay[]> {
  const out: SaferPlay[] = [];
  for (let i = 0; i < p.plays.length; i++) {
    const { seat, card } = p.plays[i];
    // Utspillet i motspill vurderes for seg: da ser du bare din egen hånd
    if (!isMine(p, seat) || (defending(p) && i === 0)) continue;
    const before: PlayState = { ...p, plays: p.plays.slice(0, i) };
    const legal = legalCards(before, seat);
    if (legal.length < 2) continue;
    const scores = await layoutScores(p, i, samples);
    const mine = scores.get(ckey(card));
    if (!mine) continue;
    let best: SaferPlay | null = null;
    for (const alt of legal) {
      if (alt.suit === card.suit && alt.rank === card.rank) continue;
      const theirs = scores.get(ckey(alt));
      if (!theirs) continue;
      let better = 0;
      let worse = 0;
      let gain = 0;
      theirs.forEach((v, k) => {
        if (v > mine[k]) better++;
        else if (v < mine[k]) worse++;
        gain += v - mine[k];
      });
      gain /= theirs.length;
      const guaranteed = worse === 0 && better >= (defending(p) ? 3 : 1);
      const cand: SaferPlay = { index: i, seat, card, alt, n: theirs.length, better, worse, gain, guaranteed };
      const rank = (x: SaferPlay) => (x.guaranteed ? 100 : 0) + x.better + x.gain;
      if (!best || rank(cand) > rank(best)) best = cand;
    }
    if (best && (best.guaranteed || (best.gain >= 0.25 && best.better >= 6))) out.push(best);
  }
  return out;
}

/** Kjenner igjen «innkomst brukt for tidlig»: med det bedre kortet vinner et godt kort hos samme hånd et stikk,
 *  men med kortet du spilte blir det stående uten innkomst og må kastes. */
function detectPattern(p: PlayState, n: PlayNote): PlayNote['pattern'] {
  if (!n.lines) return undefined;
  const start = Math.floor(n.index / 4) * 4;
  const groups = (line: Line) => {
    const seq = [...p.plays.slice(start, n.index), ...line.plays];
    const out: PlayedCard[][] = [];
    for (let i = 0; i + 4 <= seq.length; i += 4) out.push(seq.slice(i, i + 4));
    return out;
  };
  const same = (a: Card, b: Card) => a.suit === b.suit && a.rank === b.rank;
  // Kort hos samme hånd som vinner et stikk i den bedre fortsettelsen
  const winners: Card[] = [];
  for (const t of groups(n.lines.better)) {
    const w = t.find((x) => x.seat === trickWinnerOf(t, p.trump));
    if (w && w.seat === n.seat) winners.push(w.card);
  }
  // …men kastes (ikke følger farge) i din fortsettelse
  for (const t of groups(n.lines.yours)) {
    const led = t[0].card.suit;
    for (const x of t) {
      if (x.seat !== n.seat || x.card.suit === led) continue;
      const c = winners.find((w) => same(w, x.card));
      if (c && !same(c, n.card)) return { kind: 'entry', stranded: c, hand: n.seat };
    }
  }
  return undefined;
}

function trickWinnerOf(t: PlayedCard[], trump: Strain): Seat {
  let best = t[0];
  for (const c of t.slice(1)) {
    const b = best.card;
    if ((c.card.suit === b.suit && c.card.rank > b.rank) || (c.card.suit === trump && b.suit !== trump)) best = c;
  }
  return best.seat;
}

/** Forslag til spill i ord, fra den bedre fortsettelsen (bare Nord/Syds kort). */
export interface TrickStep {
  number: number; // stikknummer (1–13)
  cards: PlayedCard[];
  winner: Seat;
  text: string;
}

/** Fortsettelsen stikk for stikk (fra og med stikket der kortet ble spilt), med tekst. */
export function lineSteps(p: PlayState, n: PlayNote, which: 'better' | 'yours' = 'better'): TrickStep[] {
  if (!n.lines) return [];
  const start = Math.floor(n.index / 4) * 4;
  const seq = [...p.plays.slice(start, n.index), ...n.lines[which].plays];
  const out: TrickStep[] = [];
  for (let i = 0; i + 4 <= seq.length; i += 4) {
    const t = seq.slice(i, i + 4);
    const w = trickWinnerOf(t, p.trump);
    const words: string[] = [];
    t.forEach((x, k) => {
      if (x.seat === 'E' || x.seat === 'W') {
        if (k === 0) words.push(`${x.seat === 'E' ? 'Øst' : 'Vest'} spiller ut`);
        return;
      }
      const who = x.seat === 'S' ? 'du' : 'Nord';
      words.push(k === 0 ? `${who === 'du' ? 'Du' : 'Nord'} spiller ${cardText(x.card)}` : `${who} legger ${cardText(x.card)}`);
    });
    const win = t.find((x) => x.seat === w)!;
    const result = w === 'N' || w === 'S' ? `${cardText(win.card)} vinner` : `${w === 'E' ? 'Øst' : 'Vest'} vinner`;
    out.push({ number: start / 4 + i / 4 + 1, cards: t, winner: w, text: `${words.join(', ')} – ${result}.` });
  }
  return out;
}

/** Forslag til spill i ord, fra den bedre fortsettelsen (bare Nord/Syds kort). */
export function suggestion(p: PlayState, n: PlayNote, maxTricks = 4): string[] {
  return lineSteps(p, n, 'better').slice(0, maxTricks).map((x) => `Stikk ${x.number}: ${x.text}`);
}

export async function analyse(p: PlayState): Promise<PlayAnalysis> {
  const leader = openingLeader(p);
  const start = ddsPosition(p.deal, p.trump, leader, [], leader);
  const res = await analysePlay(start, p.plays.map((x) => cardPbn(x.card)).join(''));
  // DDS gir stikk for spilleførers side før kort 0, etter kort 0, … Vi regner alltid i stikk for Nord/Syd
  const trace = defending(p) ? res.tricks.map((x) => 13 - x) : res.tricks;
  const notes: PlayNote[] = [];
  for (let i = 0; i < p.plays.length && i + 1 < trace.length; i++) {
    const { seat, card } = p.plays[i];
    const ns = seat === 'N' || seat === 'S';
    const before = trace[i];
    const after = trace[i + 1];
    if ((ns && after < before) || (!ns && after > before)) {
      let best: Card[] = [];
      if (ns) {
        const sub: PlayState = { ...p, plays: p.plays.slice(0, i) };
        best = await bestCards(sub);
      }
      const note: PlayNote = { index: i, seat, card, before, after, best };
      // Makkers kort i motspill er robotens, så der holder det å vise hva som var bedre
      if (isMine(p, seat) && best.length) {
        const alt = best[best.length - 1];
        note.mc = await compareOverLayouts(p, i, card, alt);
        if (!unlucky(note)) {
          note.lines = { yours: await bestLine(p, i, card), better: await bestLine(p, i, alt) };
          if (!defending(p)) note.pattern = detectPattern(p, note);
        }
      }
      notes.push(note);
    }
  }
  return { start: trace[0], after: trace.slice(1), notes };
}

/** Tommelfingerregelen for motspill som passer til feilen, hvis det finnes en. */
function defenceTip(p: PlayState, n: PlayNote, t: ReturnType<typeof tricks>): string {
  const alt = n.best[n.best.length - 1];
  // Er kort i flere farger like gode, passer ingen av reglene
  if (!alt || n.best.some((c) => c.suit !== alt.suit)) return '';
  const pos = t.current.length;
  if (!pos) {
    const partnerSuit = t.completed.find((x) => x.cards[0].seat === 'N')?.cards[0].card.suit;
    if (partnerSuit && alt.suit === partnerSuit && n.card.suit !== partnerSuit) return ' Returner makkers farge når du ikke har noe klart bedre.';
    if (alt.suit === p.trump && n.card.suit !== p.trump) return ' Trumf ut hindrer spillefører i å trumfe tapere på blindemann.';
    if (n.card.suit !== alt.suit) return ` Her var det bedre å bytte til ${SUIT_NAME[alt.suit]}.`;
    return '';
  }
  const led = t.current[0].card.suit;
  if (alt.suit === p.trump && led !== p.trump && n.card.suit !== p.trump) return ' Her burde du trumfet.';
  if (alt.suit !== n.card.suit || alt.suit !== led) return n.card.suit !== led && alt.suit !== n.card.suit ? ` Kast heller ${SUIT_NAME[alt.suit]}: ${SUIT_NAME[n.card.suit]}kortet trengte du senere.` : '';
  if (pos === 1 && n.card.rank > alt.rank) return ' Annenhånd lavt: spar de høye kortene til de kan slå noe.';
  if (pos === 1 && n.card.rank < alt.rank && t.current[0].card.rank >= 10) return ' Dekk en honnør med en honnør når det kan gi dere et stikk i fargen.';
  if (pos === 2 && n.card.rank < alt.rank) return ' Tredjehånd høyt: når makker har spilt lavt, prøver du å vinne stikket.';
  if (pos === 3 && n.card.rank < alt.rank) return ' Som sistemann kunne du tatt stikket her.';
  return '';
}

/** Kort forklaring av en feil, med enkle tommelfingerregler der de passer. */
/** Gaven fra motspillet som senere rettet opp en feil, hvis det finnes en. */
export function recoveredBy(n: PlayNote, notes: PlayNote[]): PlayNote | undefined {
  if (n.seat === 'E' || n.seat === 'W') return undefined;
  return notes.find((g) => g.index > n.index && (g.seat === 'E' || g.seat === 'W'));
}

export function explainNote(p: PlayState, n: PlayNote, notes: PlayNote[] = []): string {
  const lost = n.before - n.after;
  const def = defending(p);
  if (def && (n.seat === 'E' || n.seat === 'W'))
    return `Spillefører ga dere ${lost === -1 ? 'et stikk' : `${-lost} stikk`} her med ${cardText(n.card)}.`;
  if (n.seat === 'E' || n.seat === 'W')
    return `Motspilleren ga dere ${-lost === 1 ? 'et stikk' : `${-lost} stikk`} her – med beste motspill hadde dere fått ${-lost === 1 ? 'ett' : -lost} stikk mindre.`;
  const sub: PlayState = { ...p, plays: p.plays.slice(0, n.index) };
  const best = n.best.slice(0, 3).map(cardText).join(' eller ');
  if (!isMine(p, n.seat))
    return `Makker spilte ${cardText(n.card)}, og det kostet ${lost === 1 ? 'et stikk' : `${lost} stikk`}. Med alle kortene synlige var ${best} bedre. Dette er ikke din feil.`;
  let tip = '';
  const trump = p.trump === 'N' ? null : (p.trump as Suit);
  const t = tricks(sub);
  if (def) tip = defenceTip(p, n, t);
  else if (trump && !t.current.length && n.best.every((c) => c.suit === trump) && n.card.suit !== trump) {
    const oppTrumps = (['E', 'W'] as Seat[]).some((s) => handOf(sub, s).some((c) => c.suit === trump));
    if (oppTrumps) tip = ' Trekk trumf før du spiller sidefargene.';
  } else if (trump && n.best.some((c) => c.suit === trump) && t.current.length && n.card.suit !== trump) {
    tip = ' Her burde du trumfet.';
  } else if (!t.current.length && n.best.length && n.best[0].rank >= 13 && n.best[0].suit === n.card.suit && n.card.rank < n.best[0].rank) {
    tip = ' Ta toppene i fargen før du gir bort et stikk.';
  } else if (t.current.length === 1 && n.card.rank > n.best[0]?.rank && n.card.suit === n.best[0]?.suit) {
    tip = ' Annenhånd lavt: spar de høye kortene.';
  }
  if (unlucky(n) && n.mc) {
    const ok = n.mc.same + n.mc.better;
    return `Rimelig spill – uflaks med fordelingen. ${cardText(n.card)} kostet et stikk akkurat her, fordi analysen ser alle kortene (${best} var bedre med denne fordelingen). ` +
      `Men i ${ok} av ${n.mc.n} tilfeldige fordelinger av ${def ? 'kortene du ikke ser' : 'motspillernes kort'} ga ${cardText(n.card)} like mange eller flere stikk, så det var et fornuftig valg.`;
  }
  const back = recoveredBy(n, notes);
  const backText = back
    ? ` ${back.seat === 'W' ? 'Vest' : 'Øst'} gjorde en feil i stikk ${Math.floor(back.index / 4) + 1} (${cardText(back.card)}) og ga deg stikkene tilbake, så det gikk bra denne gangen.`
    : '';
  if (n.pattern?.kind === 'entry') {
    const hand = n.pattern.hand === 'N' ? 'Nord' : 'deg';
    const handTo = n.pattern.hand === 'N' ? 'blindemann (Nord)' : 'hånden din';
    const first = [...n.best].reverse().find((c) => !(c.suit === n.pattern!.stranded.suit && c.rank === n.pattern!.stranded.rank)) ?? n.best[0];
    const stranded = back
      ? `Med beste motspill ville ${cardText(n.pattern.stranded)} blitt stående hos ${hand} uten noen vei tilbake.${backText}`
      : `Da ble ${cardText(n.pattern.stranded)} stående hos ${hand} uten noen vei tilbake, og måtte kastes.`;
    return `Du brukte ${cardText(n.card)} – innkomsten til ${handTo} – for tidlig. ${stranded} ` +
      `Spill heller ${cardText(first)} først og ta stikkene i den andre hånden, og bruk ${cardText(n.card)} senere for å komme over og ta ${cardText(n.pattern.stranded)}.`;
  }
  const full = tricks({ ...p, plays: p.plays.slice(0, Math.floor(n.index / 4) * 4 + 4) }).completed;
  const trickWon = full.length > Math.floor(n.index / 4) && ['N', 'S'].includes(full[Math.floor(n.index / 4)].winner);
  const wonText = trickWon ? 'Dere vant stikket, men ' : '';
  const cost = lost === 1 ? 'et stikk' : `${lost} stikk`;
  if (back)
    return def
      ? `${wonText}${cardText(n.card)} kunne kostet ${cost}, men spillefører gjorde selv en feil i stikk ${Math.floor(back.index / 4) + 1} og ga det tilbake. Bedre: ${best}.${tip}`
      : `${wonText}${cardText(n.card)} ville kostet ${cost} senere mot beste motspill. Motspillet gjorde selv en feil i stikk ${Math.floor(back.index / 4) + 1} og ga det tilbake. Tryggere: ${best}.${tip}`;
  const mcText = n.mc && n.mc.worse > 0 ? ` I ${n.mc.worse} av ${n.mc.n} tilfeldige fordelinger av ${def ? 'kortene du ikke ser' : 'motspillernes kort'} var ${best.split(' eller ')[0]} bedre, så det var en reell feil.` : '';
  return `${wonText}${cardText(n.card)} kostet ${cost} ${trickWon ? 'senere i spillet' : ''}. Bedre: ${best}.${tip}${mcText}`.replace(' .', '.');
}

/** Tekst for et sikrere spill. */
export function explainSafer(x: SaferPlay, def = false): string {
  const yours = cardText(x.card);
  const alt = cardText(x.alt);
  if (x.guaranteed)
    return `${def ? 'Bedre kort' : 'Sikrere spill'}: ${alt} i stedet for ${yours} ga minst like mange stikk i alle ${x.n} fordelingene vi prøvde, og flere i ${x.better} av dem.`;
  return `Bedre sjanse: ${alt} i stedet for ${yours} ga i snitt ${x.gain.toFixed(1).replace('.', ',')} stikk mer (bedre i ${x.better}, dårligere i ${x.worse} av ${x.n} fordelinger).`;
}

export interface ClaimResult {
  ok: boolean;
  /** Kortene som spilles ut når kravet godtas (en spilleplan som holder for alle fordelingene som ble sjekket). */
  plays: PlayedCard[];
  /** Forklaring når kravet avvises. */
  reason: string;
}

const key = (c: Card) => `${c.suit}${c.rank}`;

/** Sjekker et krav om at NS ender med `target` stikk totalt. Kravet godtas bare hvis det finnes én spilleplan
 *  som holder mot beste motspill, både med de faktiske kortene og med tilfeldige fordelinger av Øst/Vests
 *  ukjente kort. Krav som er avhengige av at en snitt går, at fargen sitter, eller at du gjetter riktig, avvises. */
export async function checkClaim(state: PlayState, target: number, samples = 12): Promise<ClaimResult> {
  // Kravet skal holde uansett, ikke bare når budrunden stemmer med kortene
  const p: PlayState = { ...state, shown: undefined };
  const left = 13 - tricks(p).completed.length;
  const want = target - nsTricks(p);
  const dd = await ddTotal(p);
  if (dd < target) {
    const can = dd - nsTricks(p);
    return {
      ok: false,
      plays: [],
      reason: `Kravet holder ikke. Med beste motspill tar dere ${can === 0 ? 'ingen' : `bare ${can}`} av de ${left} siste stikkene, ikke ${want}.`,
    };
  }
  const q: PlayState = { ...p, plays: [...p.plays] };
  while (!isOver(q)) {
    const seat = toPlay(q);
    const t = tricks(q);
    if (seat === 'E' || seat === 'W') {
      const cs = await bestCards(q); // motspillet gjør det beste det kan mot de faktiske kortene
      q.plays.push({ seat, card: cs[cs.length - 1] });
      continue;
    }
    const layouts = [q.deal, ...sampleDeals(q, q.plays.length, samples).deals];
    const worst = new Map<string, number>();
    for (const deal of layouts) {
      const ft = await solveBoard(ddsPosition(deal, q.trump, openingLeader(q), q.plays, t.leader));
      const got = new Map(expand(ft).map((x) => [key(x.card), x.score]));
      for (const c of legalCards(q, seat)) {
        const v = nsTricks(q) + (got.get(key(c)) ?? 0);
        worst.set(key(c), Math.min(worst.get(key(c)) ?? 99, v));
      }
    }
    const ok = legalCards(q, seat)
      .filter((c) => (worst.get(key(c)) ?? 0) >= target)
      .sort((a, b) => (worst.get(key(b)) ?? 0) - (worst.get(key(a)) ?? 0) || a.rank - b.rank);
    if (!ok.length) {
      return {
        ok: false,
        plays: [],
        reason:
          `Kravet holder bare hvis motspillernes kort sitter gunstig. Fra stikk ${t.completed.length + 1} finnes det ingen ` +
          `spilleplan som sikrer ${want} stikk uansett hvordan Øst og Vest har kortene (for eksempel må en snitt gå, ` +
          `en farge sitte, eller du må gjette hvor et kort er).`,
      };
    }
    q.plays.push({ seat, card: ok[0] });
  }
  return { ok: true, plays: q.plays.slice(p.plays.length), reason: '' };
}

// ---------- Hvor ofte står kontrakten? ----------
export interface ContractOdds {
  made: number;
  n: number;
  /** Et kort hos motspillet som måtte sitte der det satt for at kontrakten skulle stå. */
  key?: { card: Card; seat: Seat };
}

const HONOUR: Record<number, string> = { 14: 'esset', 13: 'kongen', 12: 'damen', 11: 'knekten' };
/** «ruterdamen», «hjerteresset» osv. */
export const honourName = (c: Card) => `${SUIT_NAME[c.suit]}${HONOUR[c.rank] ?? rankLabel(c.rank)}`;

/** Hvor ofte en kontrakt står over tilfeldige fordelinger av Øst/Vests kort (perfekt spill i hver fordeling),
 *  og hvilket honnørkort som satt gunstig i det faktiske spillet. */
export async function contractOdds(deal: Deal, call: string, declarer: Seat, samples = 20, shown?: Shown): Promise<ContractOdds> {
  const trump = call.slice(1) as Strain;
  const need = Number(call[0]) + 6;
  const base: PlayState = { deal, trump, declarer, plays: [], shown };
  const { deals } = sampleDeals(base, 0, samples);
  let made = 0;
  for (const d of deals) if ((await ddTotal({ ...base, deal: d })) >= need) made++;
  const res: ContractOdds = { made, n: deals.length };
  const actual = await ddTotal(base);
  if (actual < need) return res;
  let worst = actual;
  for (const seat of ['E', 'W'] as const) {
    const other = seat === 'E' ? 'W' : 'E';
    for (const h of deal[seat].filter((c) => c.rank >= 11).sort((a, b) => b.rank - a.rank)) {
      const low = deal[other].filter((c) => c.suit === h.suit).sort((a, b) => a.rank - b.rank)[0];
      if (!low || low.rank > h.rank) continue;
      const swap = (cs: Card[], out: Card, inn: Card) => cs.map((c) => (c.suit === out.suit && c.rank === out.rank ? inn : c));
      const d: Deal = { ...deal, [seat]: swap(deal[seat], h, low), [other]: swap(deal[other], low, h) };
      const got = await ddTotal({ ...base, deal: d });
      if (got < need && got < worst) {
        worst = got;
        res.key = { card: h, seat };
      }
    }
  }
  return res;
}
