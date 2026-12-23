// Øvingsøkter: utdeling etter tema, robotbud og vurdering av dine bud.
import { type Deal, type Seat, dealCards, handInfo, rng } from '../engine/cards';
import { type Auction, type Call, isFinished, toAct } from '../engine/auction';
import { type Evaluation, chooseCall, evaluateCall } from './engine';

export type ThemeId = 'blandet' | 'aapning' | 'svar-farge' | 'svar-1nt' | 'svar-2';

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
];

export interface Session {
  theme: ThemeId;
  seed: number;
  deal: Deal;
  auction: Auction;
  evaluations: Record<number, Evaluation>;
  /** Du har sett fasiten for disse kortene og melder på nytt. Slike bud teller ikke i statistikken. */
  retry?: boolean;
}

/** Motstanderne holder seg stille i denne versjonen: ingen åpningsstyrke og ingen lang farge. */
const quiet = (d: Deal) =>
  (['E', 'W'] as Seat[]).every((s) => {
    const h = handInfo(d[s]);
    return h.hp <= 9 && Math.max(...Object.values(h.len)) <= 5;
  });

function fits(theme: ThemeId, d: Deal, dealer: Seat): boolean {
  if (!quiet(d)) return false;
  const open = (seat: Seat) => chooseCall({ dealer: seat, calls: [] }, d[seat]).call;
  switch (theme) {
    case 'aapning':
      return true;
    case 'svar-farge':
      return ['1C', '1D', '1H', '1S'].includes(open('N'));
    case 'svar-1nt':
      return open('N') === '1N';
    case 'svar-2':
      return ['2C', '2D', '2H', '2S', '2N'].includes(open('N'));
    case 'blandet':
      return open(dealer) !== 'P' || open('N') !== 'P';
  }
}

export function newSession(theme: ThemeId, seed = Math.floor(Math.random() * 2 ** 31)): Session {
  for (let tries = 0; tries < 5000; tries++, seed++) {
    const random = rng(seed);
    const deal = dealCards(random);
    const dealer: Seat = theme === 'aapning' ? 'S' : theme === 'blandet' ? (random() < 0.5 ? 'N' : 'S') : 'N';
    if (fits(theme, deal, dealer)) return advance({ theme, seed, deal, auction: { dealer, calls: [] }, evaluations: {} });
  }
  throw new Error('Fant ingen passende utdeling');
}

/** Spiller av session på nytt med samme kort. */
export function replay(s: Session): Session {
  return advance({ ...s, auction: { dealer: s.auction.dealer, calls: [] }, evaluations: {}, retry: true });
}

/** Går tilbake til før bud nummer `index` (ditt bud), med samme kort, så du kan melde på nytt. */
export function rewind(s: Session, index: number): Session {
  const evaluations: Record<number, Evaluation> = {};
  for (const [k, v] of Object.entries(s.evaluations)) if (Number(k) < index) evaluations[Number(k)] = v;
  return { ...s, auction: { ...s.auction, calls: s.auction.calls.slice(0, index) }, evaluations, retry: true };
}

/** Hele budrunden slik den ville gått med systemets bud også for deg. */
export function recommendedAuction(s: Session): Auction {
  const a: Auction = { dealer: s.auction.dealer, calls: [] };
  while (!isFinished(a) && a.calls.length < 40) {
    const seat = toAct(a);
    a.calls.push(seat === 'N' || seat === 'S' ? chooseCall(a, s.deal[seat]).call : 'P');
  }
  return a;
}

/** Lar robotene melde til det er din tur (Syd) eller budrunden er over. */
export function advance(s: Session): Session {
  const auction: Auction = { ...s.auction, calls: [...s.auction.calls] };
  while (!isFinished(auction) && toAct(auction) !== 'S') {
    const seat = toAct(auction);
    const call: Call = seat === 'N' ? chooseCall(auction, s.deal.N).call : 'P';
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
export function restoreSession(theme: ThemeId, seed: number, deal: Deal, dealer: Seat, calls: Call[]): Session {
  const evaluations: Record<number, Evaluation> = {};
  calls.forEach((c, i) => {
    const a: Auction = { dealer, calls: calls.slice(0, i) };
    if (toAct(a) === 'S') evaluations[i] = evaluateCall(a, deal.S, c);
  });
  return { theme, seed, deal, auction: { dealer, calls: [...calls] }, evaluations };
}
