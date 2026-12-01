import { describe, expect, it } from 'vitest';
import { nextSeat, type Seat, type Suit } from '../engine/cards';
import { parseDealPbn } from './pbnExport';
import { type PlayState, trickWinner } from './game';
import { analyse, explainNote, suggestion } from './analysis';
import type { PlayedCard } from './pbn';

/** Leser kortspillet fra PBN-linjer (kolonner i fast rekkefølge fra utspilleren). */
function playsFromPbn(lines: string, first: Seat, trump: 'N' | Suit): PlayedCard[] {
  const R: Record<string, number> = { A: 14, K: 13, Q: 12, J: 11, T: 10 };
  const cols = [0, 1, 2, 3].map((k) => nextSeat(first, k));
  const plays: PlayedCard[] = [];
  let leader = first;
  for (const l of lines.trim().split('\n')) {
    const cs = l.trim().split(' ').map((x, i) => ({ seat: cols[i], card: { suit: x[0] as Suit, rank: R[x[1]] ?? Number(x[1]) } }));
    const trick = [0, 1, 2, 3].map((k) => cs.find((c) => c.seat === nextSeat(leader, k))!);
    plays.push(...trick);
    leader = trickWinner(trick, trump);
  }
  return plays;
}

describe('analyse av spilleføring', () => {
  it('kjenner igjen innkomst brukt for tidlig, og foreslår riktig spill (spill fra mobilen)', async () => {
    const deal = parseDealPbn('N:A762.A8.Q75.KT74 Q98.K532.T643.Q5 KT5.Q96.K8.A9832 J43.JT74.AJ92.J6');
    const plays = playsFromPbn(
      `D2 D5 D6 D8
       C6 C4 C5 CA
       CJ CK CQ C2
       H4 CT H2 C3
       S3 C7 S8 C9
       H7 H8 H3 C8
       S4 S2 S9 SK
       SJ SA SQ S5
       HT HA H5 H6
       DA D7 D3 DK
       HJ S6 HK H9
       D9 DQ DT HQ
       DJ S7 D4 ST`,
      'W',
      'N',
    );
    const p: PlayState = { deal, trump: 'N', declarer: 'S', plays };
    const a = await analyse(p);
    const n = a.notes.find((x) => x.seat === 'N' && Math.floor(x.index / 4) === 8)!;
    expect(n.pattern).toEqual({ kind: 'entry', stranded: { suit: 'S', rank: 7 }, hand: 'N' });
    expect(explainNote(p, n, a.notes)).toContain('innkomsten til blindemann');
    expect(n.lines!.better.ns).toBe(12);
    expect(suggestion(p, n)[0]).toBe('Stikk 9: Nord spiller ♠6, du legger ♠10 – ♠10 vinner.');
  });
});
