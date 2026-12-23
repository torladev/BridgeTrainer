// Feilene dine: bud og kort som var feil, lagret på enheten så du kan møte de samme stillingene igjen.
import type { Card, Seat } from '../engine/cards';
import type { Call } from '../engine/auction';
import { type Session, type ThemeId, restoreSession } from '../bidding/practice';
import { evaluateCall } from '../bidding/engine';
import { type PlayState, defending, isMine } from '../play/game';
import { type PlayAnalysis, explainNote, explainSafer, unlucky } from '../play/analysis';
import { type PlayedCard, dealPbn } from '../play/pbn';
import { parseDealPbn } from '../play/pbnExport';
import type { GameRecord } from './history';

interface Base {
  id: string;
  date: string; // ISO
  theme: ThemeId;
  opps: boolean;
  dealer: Seat;
  deal: string; // PBN
  /** Riktige svar på rad. */
  streak: number;
  /** Når den skal øves på igjen (ms). */
  due: number;
  /** Sist du prøvde den (ms). */
  last?: number;
}
/** calls er budene før ditt. */
export interface BidMistake extends Base { kind: 'bid'; calls: Call[]; made: Call }
/** calls er hele budrunden, plays er kortene før ditt. */
export interface PlayMistake extends Base { kind: 'play'; calls: Call[]; plays: PlayedCard[]; made: Card; why: string }
export type Mistake = BidMistake | PlayMistake;

export interface MistakeBook {
  items: Mistake[];
  /** Feil du har lært av, så de ikke legges inn igjen. */
  learned: string[];
  /** Feil du har fjernet selv. */
  removed: string[];
  /** Spill i historikken der kortene er sjekket for feil. */
  scanned: string[];
  /** Budene i historikken er hentet inn. */
  imported: boolean;
}
export const EMPTY_BOOK: MistakeBook = { items: [], learned: [], removed: [], scanned: [], imported: false };

/** Så mange riktige svar på rad før en feil er lært. */
export const NEEDED = 2;
const MAX_ITEMS = 80;
const WAIT = 18 * 3600 * 1000; // «i morgen», også når du øver litt tidligere på dagen

const cardId = (c: Card) => `${c.suit}${c.rank}`;

/** Budene som var klart feil. Grensesaker tas ikke med. */
export function bidMistakes(s: Session, date: string): BidMistake[] {
  const deal = dealPbn(s.deal);
  return Object.entries(s.evaluations)
    .filter(([, e]) => e.verdict === 'bad')
    .map(([i, e]) => {
      const calls = s.auction.calls.slice(0, Number(i));
      return {
        kind: 'bid', id: `b|${deal}|${s.auction.dealer}|${calls.join(' ')}`, date, theme: s.theme, opps: !!s.opps,
        dealer: s.auction.dealer, deal, calls, made: e.call, streak: 0, due: 0,
      };
    });
}

/** Kortene som var reelle feil ut fra det du kunne se. Uflaks med fordelingen tas ikke med. */
export function playMistakes(s: Session, p: PlayState, a: PlayAnalysis, date: string): PlayMistake[] {
  const deal = dealPbn(s.deal);
  const found = new Map<number, string>();
  for (const n of a.notes) if (isMine(p, n.seat) && n.mc && !unlucky(n)) found.set(n.index, explainNote(p, n));
  for (const x of a.safer ?? []) if (x.guaranteed && x.better >= 5 && !found.has(x.index)) found.set(x.index, explainSafer(x, defending(p)));
  return [...found].sort(([x], [y]) => x - y).map(([index, why]) => {
    const plays = p.plays.slice(0, index);
    return {
      kind: 'play', id: `p|${deal}|${s.auction.calls.join(' ')}|${plays.map((x) => cardId(x.card)).join('')}`, date, theme: s.theme, opps: !!s.opps,
      dealer: s.auction.dealer, deal, calls: [...s.auction.calls], plays, made: p.plays[index].card, why, streak: 0, due: 0,
    };
  });
}

export function sessionOf(g: GameRecord): Session {
  return restoreSession(g.theme, g.seed, parseDealPbn(g.deal), g.dealer, g.calls, !!g.opps);
}

/** Legger til nye feil. De du har fra før eller har lært, blir stående som de er. */
export function addMistakes(book: MistakeBook, list: Mistake[]): MistakeBook {
  const known = new Set([...book.items.map((x) => x.id), ...book.learned, ...book.removed]);
  const fresh = list.filter((x) => !known.has(x.id) && known.add(x.id));
  if (!fresh.length) return book;
  const items = [...fresh, ...book.items].sort((a, b) => b.date.localeCompare(a.date)).slice(0, MAX_ITEMS);
  return { ...book, items };
}

/** Feilene som er klare til øving: de du ikke har prøvd først, og de du bommet på sist til slutt. */
export function ready(book: MistakeBook, now = Date.now()): Mistake[] {
  return inOrder(book.items.filter((x) => x.due <= now));
}
export const inOrder = (items: Mistake[]) => [...items].sort((a, b) => (a.last ?? 0) - (b.last ?? 0) || b.date.localeCompare(a.date));

/** Etter et svar: riktig to ganger på rad, med minst en dag mellom, og feilen er lært. */
export function answer(book: MistakeBook, id: string, ok: boolean, now = Date.now()): MistakeBook {
  const x = book.items.find((m) => m.id === id);
  if (!x) return book;
  const early = now < x.due; // øvd før tiden: teller ikke som et nytt riktig svar
  const streak = ok ? x.streak + (early ? 0 : 1) : 0;
  if (streak >= NEEDED)
    return { ...book, items: book.items.filter((m) => m.id !== id), learned: [id, ...book.learned].slice(0, 300) };
  const next = { ...x, streak, last: now, due: ok ? (early ? x.due : now + WAIT) : now };
  return { ...book, items: book.items.map((m) => (m.id === id ? next : m)) };
}

export const clearMistakes = (book: MistakeBook): MistakeBook => ({ ...book, items: [], removed: [...book.items.map((x) => x.id), ...book.removed].slice(0, 300) });

/** Er budet fortsatt feil? Svaret kan endre seg når du endrer budsystemet i innstillingene. */
export function stillWrong(m: Mistake): boolean {
  if (m.kind === 'play') return true;
  try {
    return evaluateCall({ dealer: m.dealer, calls: m.calls }, parseDealPbn(m.deal).S, m.made).verdict === 'bad';
  } catch {
    return false;
  }
}
