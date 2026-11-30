import { describe, expect, it } from 'vitest';
import { dealCards, rng } from '../engine/cards';
import { dealPbn } from './pbn';
import { gameToPbn, parseDealPbn } from './pbnExport';
import { type PlayState, isOver, legalCards, robotCard, toPlay } from './game';
import { pickBest } from './analysis';

describe('PBN-eksport', () => {
  it('leser tilbake samme utdeling', () => {
    const d = dealCards(rng(42));
    expect(parseDealPbn(dealPbn(d))).toEqual(d);
  });

  it('skriver budrunde, kontrakt, resultat og spill', () => {
    const deal = dealCards(rng(7));
    const p: PlayState = { deal, trump: 'N', declarer: 'N', plays: [] };
    while (!isOver(p)) {
      const seat = toPlay(p);
      p.plays.push({ seat, card: seat === 'E' || seat === 'W' ? robotCard(p, seat) : legalCards(p, seat)[0] });
    }
    const text = gameToPbn({ date: '2026-11-30T20:00:00Z', board: 3, deal, auction: { dealer: 'N', calls: ['1N', 'P', '3N', 'P', 'P', 'P'] }, play: p });
    expect(text).toContain('[Contract "3NT"]');
    expect(text).toContain('[Declarer "N"]');
    expect(text).toContain('[Auction "N"]\n1NT Pass 3NT Pass\nPass Pass');
    expect(text).toContain('[Play "E"]');
    expect(text).toMatch(/\[Result "\d+"\]/);
    const playLines = text.split('[Play "E"]\n')[1].trim().split('\n');
    expect(playLines).toHaveLength(13);
  });
});

describe('beste kontrakt', () => {
  const res = (t: Record<string, number>) => (['N', 'S', 'H', 'D', 'C'] as const).map((s) => ({ strain: s, tricks: t[s] ?? 6, declarer: 'S' as const }));
  it('velger delkontrakt på riktig nivå, ikke 1♠ med overstikk', () => {
    expect(pickBest(res({ N: 8, S: 9, H: 9, D: 9, C: 6 }))?.call).toBe('3S');
  });
  it('velger utgang framfor å melde for høyt', () => {
    expect(pickBest(res({ S: 11 }))?.call).toBe('4S');
  });
  it('velger det som gir flest poeng', () => {
    expect(pickBest(res({ N: 9, S: 10 }))?.call).toBe('4S'); // 420 mot 400
    expect(pickBest(res({ N: 10, S: 10 }))?.call).toBe('3N'); // 430 mot 420
    expect(pickBest(res({ N: 12, S: 12 }))?.call).toBe('6N');
  });
});
