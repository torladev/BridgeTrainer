import { describe, expect, it } from 'vitest';
import { parseDealPbn } from './pbnExport';
import { type PlayState, isOver, nsTricks } from './game';
import { checkClaim } from './analysis';

// 12 sikre stikk i grand. Det 13. krever at kløversnittet går (♣K hos Øst i det første spillet).
const state = (pbn: string): PlayState => ({
  deal: parseDealPbn(pbn),
  trump: 'N',
  declarer: 'S',
  plays: [{ seat: 'W', card: { suit: 'S', rank: 5 } }],
});
const kingRight = state('N:AKQJ.AKQJ.AKQ.32 T98.T98.JT9.KJT9 432.432.5432.AQ4 765.765.876.8765');
// Samme, men Øst har ♦E: motspillet har alltid ett stikk.
const aceOut = state('N:AKQJ.AKQJ.KQJ.32 T98.T98.AT9.KJT9 432.432.5432.AQ4 765.765.876.8765');

describe('krev stikk', () => {
  it('godtar et krav som holder uansett hvordan kortene sitter, og spiller det ut', async () => {
    const r = await checkClaim(kingRight, 12);
    expect(r.ok).toBe(true);
    const end = { ...kingRight, plays: [...kingRight.plays, ...r.plays] };
    expect(isOver(end)).toBe(true);
    expect(nsTricks(end)).toBeGreaterThanOrEqual(12);
  });
  it('avviser alle 13 når det bare holder fordi snittet går', async () => {
    const r = await checkClaim(kingRight, 13);
    expect(r.ok).toBe(false);
    expect(r.reason).toContain('sitter gunstig');
  });
  it('avviser og sier hvor mange motspillet tar når motspillet har et sikkert stikk', async () => {
    const r = await checkClaim(aceOut, 13);
    expect(r.ok).toBe(false);
    expect(r.reason).toContain('bare 12 av de 13');
  });
});

describe('resten står uansett', () => {
  it('kjenner igjen når alle NS sine kort er toppkort, og gir dere resten', async () => {
    const { restStands, playOutRest, nsTricks: ns, isOver: over } = await import('./game');
    // NS har bare toppkort; Nord spiller ut (Vest er spillefører i oppsettet, så Nord er utspiller)
    const deal = parseDealPbn('N:AKQJ.AKQJ.AKQJ.A 65432.65432.765. T987.T987.T98.KQ ..432.JT98765432');
    const p: PlayState = { deal, trump: 'N', declarer: 'W', plays: [] };
    expect(restStands(p)).toBe(true);
    const done = playOutRest(p);
    expect(over(done)).toBe(true);
    expect(ns(done)).toBe(13);
    // Med trumf igjen hos motspillet står det ikke
    expect(restStands({ ...p, trump: 'C' })).toBe(false);
    // Ikke midt i et stikk, og ikke når et kort ikke er toppkort
    expect(restStands({ ...p, plays: [{ seat: 'N', card: { suit: 'S', rank: 14 } }] })).toBe(false);
    expect(restStands(kingRight)).toBe(false);
  });
});

describe('hvor ofte står kontrakten', () => {
  it('3NT med 23 hp står bare med ruterdamen hos Øst (spill fra mobilen)', async () => {
    const { contractOdds, honourName } = await import('./analysis');
    const deal = parseDealPbn('N:Q3.A964.643.K987 AJT82.85.Q7.QT52 K95.QJ3.AKJT2.63 764.KT72.985.AJ4');
    const o = await contractOdds(deal, '3N', 'S');
    expect(o.made / o.n).toBeLessThan(0.6);
    expect(o.key && honourName(o.key.card)).toBe('ruterdamen');
    expect(o.key?.seat).toBe('E');
  });
});
