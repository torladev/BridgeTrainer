import { describe, expect, it } from 'vitest';
import { type Hand, type Suit, type Deal, handInfo, rankLabel } from '../engine/cards';
import { chooseCall } from '../bidding/engine';
import { leadAdvice } from '../play/game';
import { LESSONS } from './lessons';

const RANK: Record<string, number> = { E: 14, K: 13, D: 12, Kn: 11 };
/** 'E K 8 5 3.K 4.D 7 2.Kn 6 3' → hånd (spar.hjerter.ruter.kløver). */
function parse(s: string): Hand {
  const suits: Suit[] = ['S', 'H', 'D', 'C'];
  return s.split('.').flatMap((part, i) => part.trim().split(/\s+/).filter(Boolean).map((r) => ({ suit: suits[i], rank: RANK[r] ?? Number(r) })));
}
const hands = LESSONS.flatMap((l) => l.blocks.flatMap((b) => ('hand' in b ? [{ lesson: l.id, ...b }] : [])));
const find = (prefix: string) => hands.find((h) => h.hand.startsWith(prefix))!;

describe('leksjoner', () => {
  it('alle eksempelhender har 13 kort og riktig hp i teksten', () => {
    for (const h of hands) {
      const cards = parse(h.hand);
      expect(cards, h.hand).toHaveLength(13);
      const m = h.caption.match(/(\d+) hp/);
      if (m) expect(handInfo(cards).hp, h.hand).toBe(Number(m[1]));
    }
  });

  it('åpningsbudene stemmer med budmotoren', () => {
    const open = (s: string) => chooseCall({ dealer: 'S', calls: [] }, parse(s)).call;
    expect(open(find('E K 8 5 3').hand)).toBe('1S');
    expect(open(find('E 8 5.K D 4 3').hand)).toBe('1C');
    expect(open(find('K D 5.E Kn 4').hand)).toBe('1N');
  });

  it('svarene stemmer med budmotoren', () => {
    const resp = (o: string, s: string) => chooseCall({ dealer: 'N', calls: [o, 'P'] }, parse(s)).call;
    expect(resp('1D', find('E D 8 5.K Kn 4').hand)).toBe('1S');
    expect(resp('1H', find('E 8 5.K Kn 4 3').hand)).toBe('3H');
    expect(resp('1N', find('E D 8 5.K 4 2').hand)).toBe('2C');
    expect(resp('1N', find('8 5.D 10 9 4 3').hand)).toBe('2D');
  });

  it('konkurransebudene stemmer med budmotoren', () => {
    const over = (dealer: 'E' | 'N', calls: string[], s: string) => chooseCall({ dealer, calls }, parse(s)).call;
    expect(over('E', ['1D'], find('K D Kn 8 5').hand)).toBe('1S');
    expect(over('E', ['1D'], find('K D 8 5.E Kn').hand)).toBe('X');
    expect(over('N', ['1D', '1S'], find('8 5.K D 7 4').hand)).toBe('X');
  });

  it('utspillene stemmer med utspillsreglene', () => {
    const lead = (s: string, trump: 'N' | 'S') => {
      const deal = { N: [], E: [], S: parse(s), W: [] } as unknown as Deal;
      const c = leadAdvice({ deal, trump, declarer: 'E', plays: [] }, 'S').card;
      return `${c.suit}${rankLabel(c.rank)}`;
    };
    expect(lead(find('K D Kn 5 3').hand, 'N')).toBe('SK');
    expect(lead(find('K 9 7 5 3').hand, 'N')).toBe('S5');
    expect(lead(find('8 5 3.E K 4').hand, 'S')).toBe('HE');
  });
});
