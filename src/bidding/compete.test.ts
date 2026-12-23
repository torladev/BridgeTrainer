import { describe, expect, it } from 'vitest';
import type { Hand, Seat, Suit } from '../engine/cards';
import { type Auction, contract, isFinished, isLegal, toAct } from '../engine/auction';
import { chooseCall, evaluateCall, explainCall } from './engine';
import { THEMES, makeCall, newSession, recommendedAuction, restoreSession } from './practice';

/** 'AQ85.KJ4.76.QT93' = spar.hjerter.ruter.kløver */
function hand(s: string): Hand {
  const ranks: Record<string, number> = { A: 14, K: 13, Q: 12, J: 11, T: 10 };
  const suits: Suit[] = ['S', 'H', 'D', 'C'];
  return s.split('.').flatMap((part, i) => [...part].map((ch) => ({ suit: suits[i], rank: ranks[ch] ?? Number(ch) })));
}
const bid = (dealer: Seat, calls: string, h: string) => chooseCall({ dealer, calls: calls.split(' ') }, hand(h)).call;
const means = (dealer: Seat, calls: string) => {
  const a: Auction = { dealer, calls: calls.split(' ') };
  return explainCall(a, a.calls.length - 1).meaning;
};

describe('når motstanderen åpner', () => {
  it.each([
    ['1D', 'KQJ85.A4.762.Q93', '1S'], // god farge
    ['1D', 'KQ85.AJ94.6.KT73', 'X'], // kort i ruter, støtte til resten
    ['1D', 'AQ8.KJ4.KQ6.QT93', '1N'], // 15–18 med stopp
    ['1S', '985.K62.AQ73.K84', 'P'], // 12 hp uten riktig fordeling
    ['1S', 'A3.K62.73.KQJ984', '2C'],
  ])('etter %s med %s: %s', (o, h, want) => expect(bid('E', o, h)).toBe(want));

  it('2♣ innmelding er naturlig, ikke den sterke åpningen', () => {
    expect(means('E', '1S 2C')).toContain('Innmelding');
    expect(means('E', '1S 2C P 3C')).not.toContain('18+');
  });
  it('du må svare på makkers opplysningsdobling, også med null poeng', () => {
    expect(bid('W', '1D X P', '9852.J74.863.742')).toBe('1S');
  });
  it('dobling av 1NT er straff', () => expect(means('E', '1N X')).toContain('traff'));
});

describe('når motstanderen melder inn', () => {
  it('negativ dobling viser den umeldte majoren', () => {
    expect(bid('N', '1D 1S', '85.KQ74.K63.J952')).toBe('X');
    expect(means('N', '1D 1S X')).toContain('Negativ dobling');
  });
  it('en major på 1-trinnet meldes i stedet for å doble', () => expect(bid('N', '1D 1H', 'KQ74.85.K63.J952')).toBe('1S'));
  it('makker passer aldri åpners supportdobling', () => {
    expect(means('N', '1D 1H 1S 2H X')).toContain('3');
    expect(bid('N', '1D P 1S 2H X P', 'KJ74.J853.Q63.52')).not.toBe('P');
  });
});

describe('fire seter som melder', () => {
  it('alle temaer gir lovlige, ferdige budrunder, og de anbefalte budene godkjennes', () => {
    for (const t of THEMES) {
      for (let i = 0; i < 40; i++) {
        let s = newSession(t.id, 500 + i * 7919);
        const rec = recommendedAuction(s);
        expect(isFinished(rec)).toBe(true);
        rec.calls.forEach((c, k) => expect(isLegal({ dealer: rec.dealer, calls: rec.calls.slice(0, k) }, c)).toBe(true));
        while (!isFinished(s.auction)) {
          expect(toAct(s.auction)).toBe('S');
          const n = s.auction.calls.length;
          s = makeCall(s, chooseCall(s.auction, s.deal.S).call);
          expect(s.evaluations[n].verdict).toBe('ok');
        }
        expect(s.auction.calls).toEqual(rec.calls);
        const back = restoreSession(t.id, s.seed, s.deal, s.auction.dealer, s.auction.calls, true);
        expect(back.evaluations).toEqual(s.evaluations);
      }
    }
  });
  it('«De melder inn» har alltid en innmelding, og «Meld inn» en åpning foran deg', () => {
    for (let i = 0; i < 25; i++) {
      const a = newSession('konkurranse', 90 + i * 101).auction;
      expect(a.calls[0]).not.toBe('P');
      expect(a.calls[1]).not.toBe('P');
      const b = newSession('innmelding', 90 + i * 101).auction;
      expect(b.dealer).toBe('E');
      expect(b.calls).toHaveLength(1);
      expect(b.calls[0]).not.toBe('P');
    }
  });
  it('uten motstandernes bud får dere alltid kontrakten', () => {
    for (let i = 0; i < 25; i++) {
      const c = contract(recommendedAuction(newSession('blandet', 90 + i * 101, false)));
      if (c) expect(['N', 'S']).toContain(c.declarer);
    }
  });
  it('å passe med en åpenbar innmelding er ikke riktig', () => {
    expect(evaluateCall({ dealer: 'E', calls: ['1D'] }, hand('AKJT85.A4.762.93'), 'P').verdict).toBe('bad');
  });
});
