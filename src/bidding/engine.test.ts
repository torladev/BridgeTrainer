import { describe, expect, it } from 'vitest';
import { type Hand, type Suit, handInfo } from '../engine/cards';
import { type Auction, isFinished, toAct, contract } from '../engine/auction';
import { chooseCall, evaluateCall, explainCall } from './engine';
import { THEMES, newSession } from './practice';
import { DEFAULT_CONFIG, setConfig } from './config';
import { afterEach } from 'vitest';

/** 'AQ85.KJ4.76.QT93' = spar.hjerter.ruter.kløver */
function hand(s: string): Hand {
  const ranks: Record<string, number> = { A: 14, K: 13, Q: 12, J: 11, T: 10 };
  const suits: Suit[] = ['S', 'H', 'D', 'C'];
  return s.split('.').flatMap((part, i) => [...part].map((ch) => ({ suit: suits[i], rank: ranks[ch] ?? Number(ch) })));
}
const open = (h: string) => chooseCall({ dealer: 'S', calls: [] }, hand(h)).call;
const respond = (opening: string, h: string) => chooseCall({ dealer: 'N', calls: [opening, 'P'] }, hand(h)).call;

describe('håndvurdering', () => {
  it('teller honnørpoeng og fordeling', () => {
    const h = handInfo(hand('AQ85.KJ4.76.QT93'));
    expect(h.hp).toBe(12);
    expect(h.len).toEqual({ S: 4, H: 3, D: 2, C: 4 });
    expect(h.balanced).toBe(true);
  });
});

describe('åpningsbud', () => {
  it.each([
    ['AQ8.KJ4.KQ6.QT93', '1N'], // 15 balansert
    ['AQ852.KJ4.76.QT9', '1S'], // 5 spar
    ['A85.K4.KJ76.QT93', '1D'], // 4-4 i minor → 1♦
    ['AQ85.KJ4.762.Q93', '1C'], // 3-3 i minor → 1♣
    ['AQ85.KJ43.762.Q9', '1C'], // 3♦ + 2♣ → 1♣
    ['85.KQJ943.762.93', '2H'], // svak 2 med god farge
    ['85.QT9843.K62.93', '2D'], // Multi med svakere farge
    ['AKQ5.AK4.AQ6.QT9', '2C'], // 22 balansert
    ['AK5.AQ4.KQ6.QT93', '2N'], // 20 balansert
    ['Q85.J94.K762.Q93', 'P'], // 8 hp
    ['8.KQT9843.762.93', '3H'], // sperre
    ['AJT874..JT2.A832', '2S'], // svak 2: tre av de fem høyeste er «god farge»
    ['9.A96.Q743.AJT32', '1C'], // 11 hp, 5-4-3-1: regelen om 20 gir åpning
    ['Q9.A96.J743.KJ32', 'P'], // 11 hp, 4-4-3-2 uten lengde: pass (11 + 4 + 4 = 19)
  ])('%s → %s', (h, call) => expect(open(h)).toBe(call));
});

describe('åpning med 11 hp er en grensesak (spill fra mobilen)', () => {
  const a: Auction = { dealer: 'S', calls: [] };
  it('1♣ med 11 hp og regelen om 20 = 19 er akseptabelt, med forklaring', () => {
    const e = evaluateCall(a, hand('K9.765.A82.KJ983'), '1C');
    expect(e.recommended.call).toBe('P');
    expect(e.verdict).toBe('warn');
    expect(e.text).toContain('11 + 5 + 3 = 19');
  });
  it('pass med 11 hp der systemet åpner er også akseptabelt', () => {
    expect(evaluateCall(a, hand('9.A96.Q743.AJT32'), 'P').verdict).toBe('warn');
  });
  it('åpning med 10 hp er fortsatt feil', () => {
    expect(evaluateCall(a, hand('Q9.765.A82.KJ983'), '1C').verdict).toBe('bad');
  });
});

describe('svar', () => {
  it('viser 4-korts major over 1♦', () => expect(respond('1D', 'AQ85.KJ4.76.QT93')).toBe('1S'));
  it('limit-høyning over 1♥', () => expect(respond('1H', 'A85.KJ43.Q6.QT93')).toBe('3H'));
  it('Stayman med 4 spar og 9 hp', () => expect(respond('1N', 'AQ85.K42.762.T93')).toBe('2C'));
  it('overføring med 5 hjerter', () => expect(respond('1N', '85.QT943.762.T93')).toBe('2D'));
  it('Smolen etter 2♦-svar på Stayman', () => {
    const a: Auction = { dealer: 'N', calls: ['1N', 'P', '2C', 'P', '2D', 'P'] };
    expect(chooseCall(a, hand('AQ85.KJ943.76.T9')).call).toBe('3S');
  });
  it('ess-svar på 2♣', () => expect(respond('2C', '852.A43.7652.T93')).toBe('2H'));
});

describe('forklaringer og vurdering', () => {
  it('forklarer 1♦-åpning etter systemet', () => {
    const e = explainCall({ dealer: 'N', calls: ['1D'] }, 0);
    expect(e.meaning).toContain('minst 4 ruter');
  });
  it('vurderer riktig og feil bud', () => {
    const a: Auction = { dealer: 'N', calls: ['1D', 'P'] };
    const h = hand('AQ85.KJ4.76.QT93');
    expect(evaluateCall(a, h, '1S').verdict).toBe('ok');
    expect(evaluateCall(a, h, '1N').verdict).toBe('bad');
  });
});

describe('slem', () => {
  // Spill fra mobilen: Nord 20 hp, Syd 13 hp med seks ruter. Roboten stoppet i 3NT, men 6NT står.
  const N = hand('A543.74.AK3.AKQ8');
  const S = hand('K2.AK2.QJT965.62');
  it('Nord inviterer til slem med kvantitativ 4NT', () => {
    const a: Auction = { dealer: 'S', calls: ['1D', 'P', '1S', 'P', '2D', 'P'] };
    expect(chooseCall(a, N).call).toBe('4N');
    expect(explainCall({ ...a, calls: [...a.calls, '4N'] }, 6).meaning).toContain('kvantitativ');
  });
  it('Syd sier ja med 13 hp og sekskortsfarge, og dere havner i 6NT', () => {
    const a: Auction = { dealer: 'S', calls: [] };
    const deal = { N, S, E: [], W: [] };
    while (!isFinished(a)) {
      const seat = toAct(a);
      a.calls.push(seat === 'N' || seat === 'S' ? chooseCall(a, deal[seat]).call : 'P');
    }
    expect(contract(a)?.call).toBe('6N');
  });
});

describe('støtte i minor (spill fra mobilen: 16 + 11 hp, ni kløver, ingen stopp i ruter)', () => {
  const N = hand('AKJ8.Q5.J4.KQ652');
  const S = hand('T2.AK62.653.A874');
  const base = ['1C', 'P', '1H', 'P', '1S', 'P'];
  it('Syd inviterer med 3♣, ikke 2NT uten stopp i ruter', () => {
    expect(chooseCall({ dealer: 'N', calls: base }, S).call).toBe('3C');
  });
  it('2♣ er preferanse med 6–10 hp, og makker inviterer i stedet for å hoppe til utgang', () => {
    const a: Auction = { dealer: 'N', calls: [...base, '2C', 'P'] };
    expect(explainCall(a, 6).meaning).toContain('Støtte til makkers kløver, 6–10 hp');
    expect(chooseCall(a, N).call).toBe('3C');
    expect(explainCall({ ...a, calls: [...a.calls, '3C'] }, 8).meaning).toContain('Invitt til utgang');
    expect(chooseCall({ dealer: 'N', calls: [...a.calls, '3C', 'P'] }, S).call).toBe('5C');
  });
  it('etter 3♣-invitt melder makker 5♣, ikke 3NT', () => {
    expect(chooseCall({ dealer: 'N', calls: [...base, '3C', 'P'] }, N).call).toBe('5C');
  });
});

describe('Stayman er ikke kløver (spill fra mobilen: 1NT–2♣–2♥–2♠)', () => {
  const N = hand('AKJ.T652.QJ.KQJ4');
  it('Nord med maksimum takker ja til invitten med 3NT, ikke 5♣', () => {
    const a: Auction = { dealer: 'N', calls: ['1N', 'P', '2C', 'P', '2H', 'P', '2S', 'P'] };
    expect(chooseCall(a, N).call).toBe('3N');
  });
});

describe('videre etter overføring (spill fra mobilen: 2NT–3♦–3♥ med 5-5 i hjerter og kløver)', () => {
  const S = hand('J.AQJ82.A5.J9864');
  const after = ['2N', 'P', '3D', 'P', '3H', 'P'];
  const run = (N: Hand) => {
    const a: Auction = { dealer: 'N', calls: [] };
    const deal = { N, S, E: [], W: [] };
    while (!isFinished(a)) {
      const seat = toAct(a);
      a.calls.push(seat === 'N' || seat === 'S' ? chooseCall(a, deal[seat]).call : 'P');
    }
    return a;
  };
  it('Syd viser kløveren med 4♣ (naturlig, slaminteresse), og budene har forklaring', () => {
    expect(chooseCall({ dealer: 'N', calls: after }, S).call).toBe('4C');
    expect(explainCall({ dealer: 'N', calls: [...after, '4C'] }, 6).meaning).toContain('slaminteresse');
    expect(explainCall({ dealer: 'N', calls: [...after, '4N'] }, 6).meaning).toContain('Kvantitativ');
  });
  it('med hjertertilpass: 4♥, så Blackwood og 6♥', () => {
    const a = run(hand('AK5.K74.KQ7.KQ32'));
    expect(a.calls.slice(6, 9)).toEqual(['4C', 'P', '4H']);
    expect(contract(a)?.call).toBe('6H');
  });
  it('uten hjertertilpass: 4NT og 6NT – åpner passer aldri på 4♣', () => {
    const a = run(hand('AK75.K7.KQJ7.KQ3'));
    expect(a.calls[8]).toBe('4N');
    expect(contract(a)?.call).toBe('6N');
  });
  it('etter 1NT er ny farge på 3-trinnet naturlig og krav', () => {
    const a: Auction = { dealer: 'N', calls: ['1N', 'P', '2D', 'P', '2H', 'P'] };
    expect(chooseCall(a, hand('5.AQJ82.A5.J9864')).call).toBe('3C');
    expect(chooseCall({ ...a, calls: [...a.calls, '3C', 'P'] }, hand('AK5.K74.Q73.KT32')).call).toBe('3H');
  });
});

describe('slem i kløver etter 2NT (spill fra mobilen: 21 + 9 hp og ti kløver)', () => {
  const N = hand('AQ3.K4.AK53.KQ94');
  const S = hand('72.AJ7.T7.AT8732');
  it('3♠-overføring, så Blackwood og 6♣', () => {
    const a: Auction = { dealer: 'N', calls: [] };
    const deal = { N, S, E: [], W: [] };
    while (!isFinished(a)) {
      const seat = toAct(a);
      a.calls.push(seat === 'N' || seat === 'S' ? chooseCall(a, deal[seat]).call : 'P');
    }
    expect(a.calls.filter((_, i) => i % 2 === 0)).toEqual(['2N', '3S', '4C', '4N', '5C', '6C', 'P']);
  });
  it('4♣ er ikke utgang: med 9+ hp passer du ikke der', () => {
    const a: Auction = { dealer: 'N', calls: ['2N', 'P', '3S', 'P', '4C', 'P'] };
    expect(chooseCall(a, S).call).toBe('4N');
  });
});

describe('lang farge etter 2♣-åpning (spill fra mobilen: 7 hjerter og renons i spar)', () => {
  const N = hand('AKQ543.5.A6.AQJ7');
  const S = hand('.KQJ8764.Q9.9862');
  it('3♥ er naturlig, og dere ender i 4♥ i stedet for 3NT', () => {
    const a: Auction = { dealer: 'N', calls: [] };
    const deal = { N, S, E: [], W: [] };
    while (!isFinished(a)) {
      const seat = toAct(a);
      a.calls.push(seat === 'N' || seat === 'S' ? chooseCall(a, deal[seat]).call : 'P');
    }
    expect(a.calls[6]).toBe('3H');
    expect(contract(a)?.call).toBe('4H');
  });
  it('over makkers 3NT melder du 4♥ med sju gode hjerter', () => {
    const a: Auction = { dealer: 'N', calls: ['2C', 'P', '2D', 'P', '2S', 'P', '3H', 'P', '3N', 'P'] };
    expect(chooseCall(a, S).call).toBe('4H');
    expect(explainCall({ ...a, calls: [...a.calls, '4H'] }, 10).meaning).toContain('lang egen farge');
  });
});

describe('slem med lang minor mot 1NT (spill fra mobilen: 16 + 14 hp og sju kløver)', () => {
  it('overføring til kløver, Blackwood og 6♣ i stedet for 3NT', () => {
    const N = hand('AK8.QJ43.A865.QT');
    const S = hand('QJ4.A6.2.AK97652');
    const a: Auction = { dealer: 'N', calls: [] };
    const deal = { N, S, E: [], W: [] };
    while (!isFinished(a)) {
      const seat = toAct(a);
      a.calls.push(seat === 'N' || seat === 'S' ? chooseCall(a, deal[seat]).call : 'P');
    }
    expect(a.calls.filter((_, i) => i % 2 === 0)).toEqual(['1N', '2S', '3C', '4N', '5H', '6C', 'P']);
  });
  it('svak hånd med lang kløver passer fortsatt på 3♣', () => {
    const a: Auction = { dealer: 'N', calls: ['1N', 'P', '2S', 'P', '3C', 'P'] };
    expect(chooseCall(a, hand('84.J6.32.QJ97652')).call).toBe('P');
  });
});

describe('meld på nytt', () => {
  it('går tilbake til før budet ditt og beholder kortene, og gir en anbefalt budrunde', async () => {
    const { rewind, recommendedAuction, makeCall } = await import('./practice');
    const s = newSession('svar-farge', 4242, false);
    const first = s.auction.calls.length;
    const after = makeCall(s, 'P');
    const back = rewind(after, first);
    expect(back.auction.calls).toEqual(s.auction.calls);
    expect(back.deal).toBe(s.deal);
    expect(Object.keys(back.evaluations)).toHaveLength(0);
    expect(isFinished(recommendedAuction(s))).toBe(true);
  });
});

describe('robotbudgivning', () => {
  it('fullfører budrunder for alle temaer uten feil når motstanderne passer', () => {
    for (const t of THEMES.filter((x) => x.id !== 'innmelding' && x.id !== 'konkurranse')) {
      for (let i = 0; i < 60; i++) {
        const s = newSession(t.id, 1000 + i * 7919, false);
        const a: Auction = { dealer: s.auction.dealer, calls: [] };
        while (!isFinished(a)) {
          const seat = toAct(a);
          a.calls.push(seat === 'N' || seat === 'S' ? chooseCall(a, s.deal[seat]).call : 'P');
          expect(a.calls.length).toBeLessThan(40);
        }
        const c = contract(a);
        if (c) expect(['N', 'S']).toContain(c.declarer);
      }
    }
  });
});

describe('valg i budsystemet', () => {
  afterEach(() => setConfig(DEFAULT_CONFIG));

  it('åpningskrav 12 hp: 11 hp med god fordeling passer', () => {
    expect(open('9.A96.Q743.AJT32')).toBe('1C');
    setConfig({ minOpen: '12' });
    expect(open('9.A96.Q743.AJT32')).toBe('P');
  });
  it('Multi av: svak 2♦ i ruter, og svak 2♥ uten krav til fargekvalitet', () => {
    setConfig({ multi: false });
    expect(open('85.93.KQJ943.762')).toBe('2D');
    expect(open('85.QT9843.K62.93')).toBe('2H');
    expect(explainCall({ dealer: 'S', calls: ['2D'] }, 0).meaning).toContain('6 ruter');
  });
  it('uten overføringer til minor er 2NT invitt', () => {
    expect(respond('1N', 'K85.Q42.K762.T93')).toBe('2C');
    setConfig({ minorTransfers: false });
    expect(respond('1N', 'K85.Q42.K762.T93')).toBe('2N');
    expect(explainCall({ dealer: 'N', calls: ['1N', 'P', '2N'] }, 2).meaning).toContain('Invitt');
  });
  it('uten Smolen brukes overføring med 5-4 i major', () => {
    setConfig({ smolen: false });
    expect(respond('1N', 'AQ85.KJ943.76.T9')).toBe('2D');
  });
  it('2♦ venter som svar på 2♣', () => {
    setConfig({ twoClubResponses: 'vent' });
    expect(respond('2C', '852.A43.7652.T93')).toBe('2D');
    expect(respond('2C', '85.AKJ43.765.T93')).toBe('2H');
  });
  it('Blackwood 14/30 bytter 5♣ og 5♦', () => {
    const a: Auction = { dealer: 'N', calls: ['1S', 'P', '3S', 'P', '4N', 'P'] };
    expect(chooseCall(a, hand('KJ85.A43.765.T93')).call).toBe('5S'); // ♥E og trumfkongen: 2 med trumfkonge
    setConfig({ blackwood: '1430' });
    const one = hand('QJ85.A43.765.T93'); // ett nøkkelkort
    expect(chooseCall(a, one).call).toBe('5C');
    setConfig({ blackwood: '3041' });
    expect(chooseCall(a, one).call).toBe('5D');
  });
});
