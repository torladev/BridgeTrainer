import { describe, expect, it } from 'vitest';
import { type Card, type Seat, handInfo, rng } from '../engine/cards';
import { contract } from '../engine/auction';
import { newDefenceSession, newSession, replay, restoreSession } from '../bidding/practice';
import { shownBy } from '../bidding/engine';
import { analyse, ddTotal } from './analysis';
import { defenceHint, robotPlay } from './defense';
import { type PlayState, isMine, isOver, leadAdvice, legalCards, nsTricks, restStands, toPlay } from './game';
import { hiddenFrom, sampleHands } from './sample';
import { signal } from './signals';
import { parseDealPbn } from './pbnExport';
import { sameCard } from './pbn';

const card = (s: string): Card => ({ suit: s[0] as Card['suit'], rank: { A: 14, K: 13, Q: 12, J: 11, T: 10 }[s[1]] ?? Number(s[1]) });
const table = (seed: number): PlayState => {
  const s = newSession('motspill', seed);
  const c = contract(s.auction)!;
  const shown = Object.fromEntries((['N', 'E', 'S', 'W'] as Seat[]).map((x) => [x, shownBy(s.auction, x)]));
  return { deal: s.deal, trump: c.call[1] as PlayState['trump'], declarer: c.declarer, plays: [], shown };
};

describe('hva spillerne ser', () => {
  const deal = parseDealPbn('N:A762.A8.Q75.KT74 Q98.K532.T643.Q5 KT5.Q96.K8.A9832 J43.JT74.AJ92.J6');
  it('motspillere ser blindemann først etter utspillet', () => {
    const p: PlayState = { deal, trump: 'N', declarer: 'E', plays: [] };
    expect(hiddenFrom(p, 'S')).toEqual(['N', 'E', 'W']);
    const q = { ...p, plays: [{ seat: 'S' as Seat, card: card('C3') }] };
    expect(hiddenFrom(q, 'S')).toEqual(['N', 'E']);
    expect(hiddenFrom(q, 'E')).toEqual(['N', 'S']);
    expect(hiddenFrom(q, 'W')).toEqual(['N', 'S']);
    expect(isMine(p, 'N')).toBe(false);
    expect(isMine({ ...p, declarer: 'S' }, 'N')).toBe(true);
  });
  it('fordelingene passer med budrunden, og kjente kort flyttes ikke', () => {
    const shown = { E: { hpMin: 15, hpMax: 17, len: { S: 0, H: 5, D: 0, C: 0 } } };
    const p: PlayState = { deal, trump: 'N', declarer: 'E', plays: [{ seat: 'S', card: card('C3') }], shown };
    const deals = sampleHands(p, ['N', 'E'], 15, rng(3));
    for (const d of deals) {
      expect(d.S).toEqual(deal.S);
      expect(d.W).toEqual(deal.W);
      expect(d.N).toHaveLength(13);
      expect(d.E).toHaveLength(13);
    }
    const ok = deals.filter((d) => { const h = handInfo(d.E); return h.hp >= 15 && h.hp <= 17 && h.len.H >= 5; });
    expect(ok.length).toBeGreaterThan(10);
  });
});

describe('markeringer og utspill', () => {
  const deal = parseDealPbn('N:9642.K83.Q75.KT7 Q8.752.T643.Q984 KT5.AJ64.K8.A532 AJ73.QT9.AJ92.J6');
  it('viser oppmuntring når makker spiller fargen, og fordeling når spillefører gjør det', () => {
    const partner: PlayState = { deal, trump: 'N', declarer: 'E', plays: [{ seat: 'S', card: card('HA') }, { seat: 'W', card: card('H9') }] };
    expect(signal(partner, 'N')).toEqual({ card: card('H8'), kind: 'fortsett' });
    const declarer: PlayState = {
      deal, trump: 'N', declarer: 'E',
      plays: [['S', 'HA'], ['W', 'H9'], ['N', 'H8'], ['E', 'H2'], ['S', 'H4'], ['W', 'HT'], ['N', 'H3'], ['E', 'H5'], ['W', 'SA']].map(([s, c]) => ({ seat: s as Seat, card: card(c) })),
    };
    expect(signal(declarer, 'N')).toEqual({ card: card('S4'), kind: 'partall' });
    expect(signal({ ...declarer, trump: 'S' }, 'N')).toBeNull();
  });
  it('spiller ut makkers farge', () => {
    const len = { S: 5, H: 0, D: 0, C: 0 };
    const p: PlayState = { deal, trump: 'N', declarer: 'E', plays: [], shown: { N: { hpMin: 8, hpMax: 17, len } } };
    expect(leadAdvice(p, 'S').card).toEqual(card('S5'));
    expect(leadAdvice({ ...p, shown: undefined }, 'S').card.suit).not.toBe('S');
  });
});

describe('motspill', () => {
  it('robotene spiller lovlig fra alle hender, og analysen regner i stikk for Nord/Syd', async () => {
    for (const [level, seed] of [['lett', 11], ['middels', 2024], ['sterk', 77]] as const) {
      const p = table(seed);
      const start = await ddTotal(p);
      while (!isOver(p)) {
        const seat = toPlay(p);
        const c = seat === 'S' ? await defenceHint(p) : await robotPlay(p, seat, level);
        expect(legalCards(p, seat).some((x) => sameCard(x, c))).toBe(true);
        p.plays.push({ seat, card: c });
      }
      const a = await analyse(p);
      expect(a.start).toBe(start);
      expect(a.after[a.after.length - 1]).toBe(nsTricks(p));
      for (const n of a.notes) {
        if (n.seat === 'N' || n.seat === 'S') expect(n.after).toBeLessThan(n.before);
        else expect(n.after).toBeGreaterThan(n.before);
        if (n.seat !== 'S') expect(n.mc).toBeUndefined();
      }
    }
  }, 60000);
  it('resten står også når motstanderne har alle toppkortene', () => {
    const deal = parseDealPbn('N:65432.65432.765. AKQJ.AKQJ.AKQJ.A T987.T98.T98.432 .7.432.KQJT98765');
    const plays = [{ seat: 'S' as Seat, card: card('S7') }];
    expect(restStands({ deal, trump: 'N', declarer: 'E', plays })).toBe(false); // midt i stikket
  });
  it('øvelsen gir ferdig budrunde der motstanderne har kontrakten, uten vurdering av budene', async () => {
    const random = rng(9);
    const s = await newDefenceSession(async () => 4, random);
    expect(['E', 'W']).toContain(contract(s.auction)!.declarer);
    expect(Object.keys(s.evaluations)).toHaveLength(0);
    expect(replay(s).auction).toEqual(s.auction);
    expect(restoreSession('motspill', s.seed, s.deal, s.auction.dealer, s.auction.calls, true).evaluations).toEqual({});
  });
});
