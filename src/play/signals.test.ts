import { describe, expect, it } from 'vitest';
import { type Card, type Hand, type Seat, rng } from '../engine/cards';
import { parseDealPbn } from './pbnExport';
import type { PlayState } from './game';
import { sampleHands } from './sample';
import { readAt, signalChoice, signalReader, signalReview } from './signals';

const card = (s: string): Card => ({ suit: s[0] as Card['suit'], rank: { A: 14, K: 13, Q: 12, J: 11, T: 10 }[s[1]] ?? Number(s[1]) });
const plays = (s: string) => s.split(' ').map((x) => ({ seat: x[0] as Seat, card: card(x.slice(1)) }));
// Syd har ♥K83 og ♠962. Vest spiller 3NT, og Nord spiller ut.
const deal = parseDealPbn('N:KT5.AJ64.K8.A532 AJ73.QT9.AJ92.J6 962.K83.Q75.KT74 Q84.752.T643.Q98');
const at = (s: string): PlayState => ({ deal, trump: 'N', declarer: 'W', plays: s ? plays(s) : [] });

describe('makker leser markeringene dine', () => {
  it('leser høyt og lavt slik kortet ser ut, ikke slik du mente det', () => {
    const before = at('NHA EH9');
    expect(signalChoice(before, 'S')).toBe('Høyt: fortsett · Lavt: bytt farge');
    expect(readAt(at('NHA EH9 SH8'), 2)?.kind).toBe('fortsett');
    expect(readAt(at('NHA EH9 SH3'), 2)?.kind).toBe('bytt');
    expect(readAt(at('NHA EH9 SHK'), 2)).toBeNull();
    expect(signalReview(at('NHA EH9 SH8'), 'S')).toEqual({ total: 1, missed: [] });
    expect(signalReview(at('NHA EH9 SH3'), 'S').missed[0]).toMatchObject({ index: 2, read: { kind: 'bytt' }, signal: { kind: 'fortsett', card: card('H8') } });
  });

  it('fordeling når spillefører spiller fargen', () => {
    const p = at('NHA EH9 SH8 WH2 NH4 EHT SHK WH5 SD5 WD3 ND8 EDA ESA');
    expect(signalChoice(p, 'S')).toBe('Høyt: partall · Lavt: oddetall');
    expect(readAt({ ...p, plays: [...p.plays, ...plays('SS2')] }, 13)?.kind).toBe('oddetall');
    expect(readAt({ ...p, plays: [...p.plays, ...plays('SS6')] }, 13)?.kind).toBe('partall');
  });

  it('ingen markering når tredjehånd prøver å vinne stikket', () => {
    expect(signalChoice(at('NH4 EH9'), 'S')).toBeNull();
    const misfits = signalReader(at('NH4 EHT SH3'), 'S');
    const hand = (s: string): Hand => s.split(' ').map(card);
    expect(misfits(hand('HK H8'))).toBe(1); // ville ha lagt kongen
    expect(misfits(hand('H8 H7'))).toBe(0);
  });

  it('makker regner oftere med honnøren etter et høyt kort enn etter et lavt', () => {
    const share = (s: string, trump: PlayState['trump'] = 'N') => {
      const deals = sampleHands({ ...at(s), trump }, ['S', 'W'], 400, rng(5));
      return deals.filter((d) => d.S.some((c) => c.suit === 'H' && c.rank >= 12)).length / 400;
    };
    expect(share('NHA EH9 SH8')).toBeGreaterThan(share('NHA EH9 SH3') + 0.2);
    // Spillefører leser ikke markeringer: da er begge hendene til motspillerne skjult
    const both = sampleHands(at('NHA EH9 SH8'), ['N', 'S'], 400, rng(5));
    expect(both).toHaveLength(400);
    for (const d of both) expect(d.S.some((c) => c.suit === 'H' && c.rank === 8)).toBe(true);
  });
});
