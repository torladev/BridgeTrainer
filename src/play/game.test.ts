import { describe, expect, it } from 'vitest';
import { dealCards, rng, type Seat } from '../engine/cards';
import { type PlayState, isOver, legalCards, nsTricks, robotCard, toPlay, tricks, trickWinner } from './game';
import { sameCard } from './pbn';

describe('spillmotor', () => {
  it('finner vinneren av et stikk med og uten trumf', () => {
    const t = [
      { seat: 'W' as Seat, card: { suit: 'H' as const, rank: 12 } },
      { seat: 'N' as Seat, card: { suit: 'H' as const, rank: 14 } },
      { seat: 'E' as Seat, card: { suit: 'S' as const, rank: 2 } },
      { seat: 'S' as Seat, card: { suit: 'H' as const, rank: 3 } },
    ];
    expect(trickWinner(t, 'N')).toBe('N');
    expect(trickWinner(t, 'S')).toBe('E');
  });

  it('robotene spiller bare lovlige kort, og spillet får 13 stikk', () => {
    for (let i = 0; i < 40; i++) {
      const random = rng(500 + i);
      const p: PlayState = {
        deal: dealCards(random),
        trump: (['N', 'S', 'H', 'D', 'C'] as const)[i % 5],
        declarer: i % 2 ? 'N' : 'S',
        plays: [],
      };
      while (!isOver(p)) {
        const seat = toPlay(p);
        const legal = legalCards(p, seat);
        const card = seat === 'E' || seat === 'W' ? robotCard(p, seat) : legal[Math.floor(random() * legal.length)];
        expect(legal.some((c) => sameCard(c, card))).toBe(true);
        p.plays.push({ seat, card });
      }
      expect(tricks(p).completed).toHaveLength(13);
      expect(nsTricks(p)).toBeGreaterThanOrEqual(0);
    }
  });
});

import { defenderCard } from './defense';

describe('motstandernes nivå', () => {
  it('sterk og lett motspiller spiller bare lovlige kort gjennom et helt spill', async () => {
    for (const level of ['sterk', 'lett'] as const) {
      const random = rng(4242);
      const p: PlayState = { deal: dealCards(random), trump: 'H', declarer: 'S', plays: [] };
      while (!isOver(p)) {
        const seat = toPlay(p);
        const legal = legalCards(p, seat);
        const card = seat === 'E' || seat === 'W' ? await defenderCard(p, seat, level) : legal[0];
        expect(legal.some((c) => sameCard(c, card))).toBe(true);
        p.plays.push({ seat, card });
      }
      expect(tricks(p).completed).toHaveLength(13);
    }
  }, 30000);
});
