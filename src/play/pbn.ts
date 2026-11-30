// Konvertering til formatet DDS bruker (PBN) og hjelpere for posisjoner under spillet.
import { type Card, type Deal, type Seat, type Strain, type Suit, SUITS_DESC, nextSeat } from '../engine/cards';

export interface PlayedCard {
  seat: Seat;
  card: Card;
}

export const DDS_SEAT: Record<Seat, number> = { N: 0, E: 1, S: 2, W: 3 };
export const DDS_STRAIN: Record<Strain, number> = { S: 0, H: 1, D: 2, C: 3, N: 4 };
export const DDS_SUITS: Suit[] = ['S', 'H', 'D', 'C'];

const RANK_CHAR = (r: number) => ({ 14: 'A', 13: 'K', 12: 'Q', 11: 'J', 10: 'T' } as Record<number, string>)[r] ?? String(r);
export const cardPbn = (c: Card) => `${c.suit}${RANK_CHAR(c.rank)}`;
export const sameCard = (a: Card, b: Card) => a.suit === b.suit && a.rank === b.rank;

/** Hender i PBN-format fra Nord: 'N:KJ73.5.AK984.K82 ...'. */
export function dealPbn(deal: Deal): string {
  const seats: Seat[] = ['N', 'E', 'S', 'W'];
  return (
    'N:' +
    seats
      .map((s) => SUITS_DESC.map((suit) => deal[s].filter((c) => c.suit === suit).sort((a, b) => b.rank - a.rank).map((c) => RANK_CHAR(c.rank)).join('')).join('.'))
      .join(' ')
  );
}

/** Kortene som ikke er spilt ennå. */
export function remainingDeal(deal: Deal, plays: PlayedCard[]): Deal {
  const out = { N: [], E: [], S: [], W: [] } as Deal;
  for (const s of ['N', 'E', 'S', 'W'] as Seat[]) out[s] = deal[s].filter((c) => !plays.some((p) => p.seat === s && sameCard(p.card, c)));
  return out;
}

/** Posisjonen før neste kort, i formatet DDS SolveBoard bruker. */
export function ddsPosition(deal: Deal, trump: Strain, openingLeader: Seat, plays: PlayedCard[], trickLeader: Seat) {
  const inTrick = plays.length % 4;
  const current = plays.slice(plays.length - inTrick);
  const suits = [0, 0, 0];
  const ranks = [0, 0, 0];
  current.forEach((p, i) => {
    suits[i] = DDS_STRAIN[p.card.suit];
    ranks[i] = p.card.rank;
  });
  void openingLeader;
  return {
    trump: DDS_STRAIN[trump],
    first: DDS_SEAT[trickLeader],
    currentTrickSuit: suits,
    currentTrickRank: ranks,
    remainCards: dealPbn(remainingDeal(deal, plays)),
  };
}

export const lho = (s: Seat) => nextSeat(s);
