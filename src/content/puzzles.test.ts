import { describe, expect, it } from 'vitest';
import { type Card, type Suit, SEATS } from '../engine/cards';
import { parseDealPbn } from '../play/pbnExport';
import { type PlayState, legalCards, toPlay } from '../play/game';
import { sameCard } from '../play/pbn';
import { bestCards, ddTotal } from '../play/analysis';
import { PUZZLES, puzzleTrump } from './puzzles';

const card = (s: string): Card => ({ suit: s[0] as Suit, rank: ({ A: 14, K: 13, Q: 12, J: 11, T: 10 } as Record<string, number>)[s[1]] ?? Number(s[1]) });

describe('spilleføringsoppgaver', () => {
  for (const pz of PUZZLES) {
    it(`${pz.title}: står med riktig spill, faller med fellen`, async () => {
      const deal = parseDealPbn(pz.deal);
      const all = SEATS.flatMap((s) => deal[s]);
      expect(SEATS.every((s) => deal[s].length === 13)).toBe(true);
      expect(new Set(all.map((c) => `${c.suit}${c.rank}`)).size).toBe(52);
      const need = Number(pz.contract[0]) + 6;
      const p: PlayState = { deal, trump: puzzleTrump(pz), declarer: pz.declarer, plays: [] };
      // Utspillet må være lovlig og fra Vest
      expect(toPlay(p)).toBe('W');
      expect(legalCards(p, 'W').some((c) => sameCard(c, pz.lead))).toBe(true);
      p.plays.push({ seat: 'W', card: pz.lead });
      expect(await ddTotal(p)).toBeGreaterThanOrEqual(need);
      // Fellen: Nord/Syd spiller fellekortene, motspillet spiller perfekt
      const trap = [...pz.trap];
      while (trap.length) {
        const seat = toPlay(p);
        if (seat === 'N' || seat === 'S') {
          const c = card(trap.shift()!);
          expect(legalCards(p, seat).some((x) => sameCard(x, c)), `${pz.id}: ${seat} kan ikke spille ${c.suit}${c.rank}`).toBe(true);
          p.plays.push({ seat, card: c });
        } else {
          const cs = await bestCards(p);
          p.plays.push({ seat, card: cs[cs.length - 1] });
        }
      }
      expect(await ddTotal(p)).toBeLessThan(need);
    });
  }
});
