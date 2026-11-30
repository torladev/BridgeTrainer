// Budgivning: bud som tekst ('1S', '3N', 'P', 'X', 'XX'), lovlighet og kontrakt.
import { type Seat, type Strain, STRAINS, SUIT_SYMBOL, nextSeat, partnerOf } from './cards';

export type Call = string;

export interface Auction {
  dealer: Seat;
  calls: Call[];
}

export const isBid = (c: Call) => /^[1-7][CDHSN]$/.test(c);
export const level = (c: Call) => Number(c[0]);
export const strain = (c: Call) => c[1] as Strain;
export const bidRank = (c: Call) => (level(c) - 1) * 5 + STRAINS.indexOf(strain(c));
export const makeBid = (lvl: number, s: Strain): Call => `${lvl}${s}`;

export function callLabel(c: Call): string {
  if (c === 'P') return 'Pass';
  if (c === 'X') return 'Dobl';
  if (c === 'XX') return 'Redobl';
  return `${c[0]}${SUIT_SYMBOL[strain(c)]}`;
}

export const seatAt = (a: Auction, i: number): Seat => nextSeat(a.dealer, i);
export const toAct = (a: Auction): Seat => seatAt(a, a.calls.length);

export function lastBidIndex(a: Auction): number {
  for (let i = a.calls.length - 1; i >= 0; i--) if (isBid(a.calls[i])) return i;
  return -1;
}

export function isLegal(a: Auction, c: Call): boolean {
  if (isFinished(a)) return false;
  if (c === 'P') return true;
  const li = lastBidIndex(a);
  if (isBid(c)) return li < 0 || bidRank(c) > bidRank(a.calls[li]);
  // Dobling: siste ikke-pass er et motstanderbud. Redobling: siste ikke-pass er en dobling av oss.
  let i = a.calls.length - 1;
  while (i >= 0 && a.calls[i] === 'P') i--;
  if (i < 0) return false;
  const byOpponent = seatAt(a, i) !== toAct(a) && seatAt(a, i) !== partnerOf(toAct(a));
  if (c === 'X') return byOpponent && isBid(a.calls[i]);
  if (c === 'XX') return byOpponent && a.calls[i] === 'X';
  return false;
}

export function isFinished(a: Auction): boolean {
  const n = a.calls.length;
  if (n >= 4 && a.calls.slice(0, 4).every((c) => c === 'P') && n === 4) return true;
  return n >= 4 && lastBidIndex(a) >= 0 && a.calls.slice(-3).every((c) => c === 'P');
}

export interface Contract {
  call: Call; // f.eks. '4S'
  declarer: Seat;
  doubled: '' | 'X' | 'XX';
}

export function contract(a: Auction): Contract | null {
  const li = lastBidIndex(a);
  if (li < 0) return null;
  const c = a.calls[li];
  const side = seatAt(a, li);
  // Spillefører: den på siden som først meldte fargen.
  let declarer = side;
  for (let i = 0; i <= li; i++) {
    const s = seatAt(a, i);
    if ((s === side || s === partnerOf(side)) && isBid(a.calls[i]) && strain(a.calls[i]) === strain(c)) {
      declarer = s;
      break;
    }
  }
  let doubled: Contract['doubled'] = '';
  for (let i = li + 1; i < a.calls.length; i++) if (a.calls[i] !== 'P') doubled = a.calls[i] as 'X' | 'XX';
  return { call: c, declarer, doubled };
}
