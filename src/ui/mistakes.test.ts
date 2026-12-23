import { describe, expect, it } from 'vitest';
import { rng } from '../engine/cards';
import { contract, isFinished } from '../engine/auction';
import { evaluateCall } from '../bidding/engine';
import { type Session, makeCall, newSession, recommendedAuction } from '../bidding/practice';
import { analyse, cardAverages, findSaferPlays } from '../play/analysis';
import { isMine, isOver, legalCards, robotCard, toPlay } from '../play/game';
import { parseDealPbn } from '../play/pbnExport';
import { sameCard } from '../play/pbn';
import { tableFor } from '../play/table';
import { EMPTY_BOOK, type BidMistake, addMistakes, answer, bidMistakes, clearMistakes, playMistakes, ready, stillWrong } from './mistakes';

const DAY = 24 * 3600 * 1000;
const date = '2026-12-23T10:00:00.000Z';
/** Passer hele veien, så det blir noen klare feil. */
const passAll = (seed: number): Session => {
  let s = newSession('svar-1nt', seed);
  while (!isFinished(s.auction)) s = makeCall(s, 'P');
  return s;
};
const some = (): BidMistake[] => [1, 900, 1800, 2700, 3600, 4500].flatMap((x) => bidMistakes(passAll(x), date));

describe('feilene dine', () => {
  it('tar med klare feil i budgivningen, i stillingen der de skjedde', () => {
    const list = some();
    expect(list.length).toBeGreaterThan(2);
    for (const m of list) {
      const ev = evaluateCall({ dealer: m.dealer, calls: m.calls }, parseDealPbn(m.deal).S, m.made);
      expect(ev.verdict).toBe('bad');
      expect(stillWrong(m)).toBe(true);
    }
  });

  it('en feil er lært etter to riktige svar på forskjellige dager, og kommer ikke inn igjen', () => {
    const list = some();
    let b = addMistakes(EMPTY_BOOK, list);
    expect(addMistakes(b, list)).toBe(b);
    const { id } = list[0];
    b = answer(b, id, true, 1000);
    expect(ready(b, 2000).some((x) => x.id === id)).toBe(false);
    expect(answer(b, id, true, 2000).items.some((x) => x.id === id)).toBe(true); // samme dag teller ikke
    expect(ready(b, 1000 + DAY).some((x) => x.id === id)).toBe(true);
    b = answer(b, id, true, 1000 + DAY);
    expect(b.items.some((x) => x.id === id)).toBe(false);
    expect(b.learned).toEqual([id]);
    expect(addMistakes(b, list)).toBe(b);
  });

  it('feil svar nullstiller, og stillingen kommer sist i køen', () => {
    const list = some();
    let b = answer(addMistakes(EMPTY_BOOK, list), list[0].id, true, 1000);
    b = answer(b, list[0].id, false, 1000 + DAY);
    const q = ready(b, 1000 + DAY);
    expect(q[q.length - 1]).toMatchObject({ id: list[0].id, streak: 0 });
    const c = clearMistakes(b);
    expect(c.items).toHaveLength(0);
    expect(c.learned).toHaveLength(0);
    expect(addMistakes(c, list)).toBe(c);
  });

  it('kort som var reelle feil, er feil også når du møter stillingen igjen', async () => {
    let seen = 0;
    for (const theme of ['motspill', 'svar-1nt'] as const) {
      for (let k = 0; k < 2; k++) {
        const random = rng(40 + k);
        const base = newSession(theme, 300 + k * 911);
        const s = { ...base, auction: recommendedAuction(base) };
        if (!contract(s.auction)) continue;
        const p = tableFor(s, [])!;
        while (!isOver(p)) {
          const seat = toPlay(p);
          const legal = legalCards(p, seat);
          p.plays.push({ seat, card: isMine(p, seat) ? legal[Math.floor(random() * legal.length)] : robotCard(p, seat) });
        }
        const a = await analyse(p);
        for (const m of playMistakes(s, p, { ...a, safer: await findSaferPlays(p) }, date)) {
          const again = tableFor({ deal: parseDealPbn(m.deal), auction: { dealer: m.dealer, calls: m.calls } }, m.plays)!;
          const all = await cardAverages(again);
          expect(all.find((x) => sameCard(x.card, m.made))!.avg).toBeLessThan(all[0].avg - 0.15);
          expect(isMine(again, toPlay(again))).toBe(true);
          seen++;
        }
      }
    }
    expect(seen).toBeGreaterThan(4);
  }, 60000);
});
