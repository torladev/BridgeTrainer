// Øvingsøkter: utdeling etter tema, robotbud og vurdering av dine bud.
import { type Deal, type Seat, dealCards, handInfo, rng } from '../engine/cards';
import { type Auction, type Call, contract, isBid, isFinished, level, toAct } from '../engine/auction';
import { type Evaluation, chooseCall, evaluateCall } from './engine';

export type ThemeId = 'blandet' | 'aapning' | 'svar-farge' | 'svar-1nt' | 'svar-2' | 'innmelding' | 'konkurranse' | 'motspill';

export interface Theme {
  id: ThemeId;
  title: string;
  desc: string;
}

export const THEMES: Theme[] = [
  { id: 'blandet', title: 'Blandet', desc: 'Tilfeldige spill der du eller makker åpner.' },
  { id: 'aapning', title: 'Åpningsbud', desc: 'Du er giver. Skal du åpne, og med hva?' },
  { id: 'svar-farge', title: 'Svar på 1 i farge', desc: 'Makker åpner 1♣, 1♦, 1♥ eller 1♠.' },
  { id: 'svar-1nt', title: 'Svar på 1NT', desc: 'Stayman, overføringer og Smolen.' },
  { id: 'svar-2', title: 'Svar på 2-åpning', desc: 'Sterk 2♣, Multi 2♦, svake 2♥/2♠ og 2NT.' },
  { id: 'innmelding', title: 'Meld inn', desc: 'Motstanderen åpner. Farge, dobling eller pass?' },
  { id: 'konkurranse', title: 'De melder inn', desc: 'Makker åpner, og motstanderen melder.' },
];

/** Kortspill der motstanderne har kontrakten. Budrunden er ferdig når du begynner. */
export const DEFENCE_THEME: Theme = { id: 'motspill', title: 'Motspill', desc: 'De har kontrakten. Prøv å beite den sammen med makker.' };
export const themeTitle = (id: ThemeId) => [...THEMES, DEFENCE_THEME].find((t) => t.id === id)?.title ?? '';

export interface Session {
  theme: ThemeId;
  seed: number;
  deal: Deal;
  auction: Auction;
  evaluations: Record<number, Evaluation>;
  /** Du har sett fasiten for disse kortene og melder på nytt. Slike bud teller ikke i statistikken. */
  retry?: boolean;
  /** Motstanderne melder. Uten dette passer de alltid. */
  opps?: boolean;
}

/** Rolige motstandere: ingen åpningsstyrke og ingen lang farge, så det er naturlig at de alltid passer. */
const quiet = (d: Deal) =>
  (['E', 'W'] as Seat[]).every((s) => {
    const h = handInfo(d[s]);
    return h.hp <= 9 && Math.max(...Object.values(h.len)) <= 5;
  });
const NS = (s: Seat) => s === 'N' || s === 'S';

function fits(theme: ThemeId, d: Deal, dealer: Seat, opps: boolean, random: () => number): boolean {
  if (!opps && !quiet(d)) return false;
  const next = (...calls: Call[]) => chooseCall({ dealer, calls }, d[toAct({ dealer, calls })]).call;
  const partnerOpens = (ok: Call[]) => {
    const o = next();
    return ok.includes(o) && (!opps || next(o) === 'P');
  };
  switch (theme) {
    case 'aapning':
      // Med vanlige kort skal du passe på omtrent annenhver hånd; her får du flere åpninger å øve på
      return next() !== 'P' || !opps || random() < 0.4;
    case 'svar-farge':
      return partnerOpens(['1C', '1D', '1H', '1S']);
    case 'svar-1nt':
      return partnerOpens(['1N']);
    case 'svar-2':
      return partnerOpens(['2C', '2D', '2H', '2S', '2N']);
    case 'innmelding': {
      const o = next();
      if (!isBid(o) || level(o) > 3 || o === '2C' || o === '2N') return false;
      return next(o) !== 'P' || random() < 0.12;
    }
    case 'konkurranse': {
      const o = next();
      if (!['1C', '1D', '1H', '1S', '1N'].includes(o)) return false;
      const over = next(o);
      return over !== 'P' && (next(o, over) !== 'P' || random() < 0.35);
    }
    case 'blandet': {
      if (!opps) return next() !== 'P' || next('P', 'P') !== 'P';
      const a = bidOut(d, dealer, opps);
      if (!a.calls.some((c, i) => c !== 'P' && NS(toAct({ dealer, calls: a.calls.slice(0, i) })))) return false;
      // Litt færre spill der motstanderne får kontrakten: da melder du som regel lite
      const c = contract(a);
      return !!c && (NS(c.declarer) || random() < 0.65);
    }
    case 'motspill': {
      const c = contract(bidOut(d, dealer, true));
      return !!c && !NS(c.declarer) && handInfo(d.S).hp >= 4;
    }
  }
}

const DEALER: Partial<Record<ThemeId, Seat>> = { aapning: 'S', innmelding: 'E' };

/** Ny utdeling som passer temaet. `opps`: skal motstanderne melde? */
export function newSession(theme: ThemeId, seed = Math.floor(Math.random() * 2 ** 31), opps = true): Session {
  if (theme === 'innmelding' || theme === 'konkurranse' || theme === 'motspill') opps = true;
  for (let tries = 0; tries < 20000; tries++, seed++) {
    const random = rng(seed);
    const deal = dealCards(random);
    const dealer: Seat = theme === 'blandet' || theme === 'motspill' ? (opps ? (['N', 'E', 'S', 'W'] as Seat[])[Math.floor(random() * 4)] : random() < 0.5 ? 'N' : 'S') : DEALER[theme] ?? 'N';
    if (fits(theme, deal, dealer, opps, random)) return begin({ theme, seed, deal, auction: { dealer, calls: [] }, evaluations: {}, opps });
  }
  throw new Error('Fant ingen passende utdeling');
}

/** Motspilløvelse: helst en kontrakt dere kan beite, og aldri en helt håpløs. `best` gir stikkene deres med
 *  perfekt spill fra alle. */
export async function newDefenceSession(best: (s: Session) => Promise<number>, random: () => number = Math.random): Promise<Session> {
  let s = newSession('motspill', Math.floor(random() * 2 ** 31));
  for (let tries = 0; tries < 25; tries++) {
    const target = 8 - level(contract(s.auction)!.call);
    const ns = await best(s);
    if (ns === target || ns === target + 1 || (ns === target - 1 && random() < 0.3)) break;
    s = newSession('motspill', Math.floor(random() * 2 ** 31));
  }
  return s;
}

/** I motspilløvelsen er hele budrunden ferdig; ellers melder robotene til det er din tur. */
const begin = (s: Session): Session => (s.theme === 'motspill' ? { ...s, auction: bidOut(s.deal, s.auction.dealer, true) } : advance(s));

/** Spiller av session på nytt med samme kort. */
export function replay(s: Session): Session {
  return begin({ ...s, auction: { dealer: s.auction.dealer, calls: [] }, evaluations: {}, retry: true });
}

/** Går tilbake til før bud nummer `index` (ditt bud), med samme kort, så du kan melde på nytt. */
export function rewind(s: Session, index: number): Session {
  const evaluations: Record<number, Evaluation> = {};
  for (const [k, v] of Object.entries(s.evaluations)) if (Number(k) < index) evaluations[Number(k)] = v;
  return { ...s, auction: { ...s.auction, calls: s.auction.calls.slice(0, index) }, evaluations, retry: true };
}

/** Hele budrunden slik den ville gått med systemets bud også for deg. */
export function recommendedAuction(s: Session): Auction {
  return bidOut(s.deal, s.auction.dealer, !!s.opps);
}

function bidOut(deal: Deal, dealer: Seat, opps: boolean): Auction {
  const a: Auction = { dealer, calls: [] };
  while (!isFinished(a) && a.calls.length < 40) {
    const seat = toAct(a);
    a.calls.push(NS(seat) || opps ? chooseCall(a, deal[seat]).call : 'P');
  }
  return a;
}

/** Lar robotene melde til det er din tur (Syd) eller budrunden er over. */
export function advance(s: Session): Session {
  const auction: Auction = { ...s.auction, calls: [...s.auction.calls] };
  while (!isFinished(auction) && toAct(auction) !== 'S') {
    const seat = toAct(auction);
    const call: Call = seat === 'N' || s.opps ? chooseCall(auction, s.deal[seat]).call : 'P';
    auction.calls.push(call);
  }
  return { ...s, auction };
}

/** Du melder et bud: vurder det og la robotene fortsette. */
export function makeCall(s: Session, call: Call): Session {
  const ev = evaluateCall(s.auction, s.deal.S, call);
  const index = s.auction.calls.length;
  return advance({
    ...s,
    auction: { ...s.auction, calls: [...s.auction.calls, call] },
    evaluations: { ...s.evaluations, [index]: ev },
  });
}

/** Gjenoppretter en økt fra spillhistorikken, og regner vurderingene av budene dine ut på nytt. */
export function restoreSession(theme: ThemeId, seed: number, deal: Deal, dealer: Seat, calls: Call[], opps: boolean): Session {
  const evaluations: Record<number, Evaluation> = {};
  calls.forEach((c, i) => {
    const a: Auction = { dealer, calls: calls.slice(0, i) };
    if (toAct(a) === 'S' && theme !== 'motspill') evaluations[i] = evaluateCall(a, deal.S, c);
  });
  return { theme, seed, deal, auction: { dealer, calls: [...calls] }, evaluations, opps };
}
