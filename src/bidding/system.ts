// Budsystemet fra Funbridge-innstillingene (se docs/BUDSYSTEM.md).
// Hver regel beskriver et bud i en gitt situasjon: hva det betyr, hva det viser,
// og hvilke hender som skal melde det. Reglene står i prioritert rekkefølge.
import {
  type HandInfo,
  type Suit,
  type Strain,
  SUITS_DESC,
  SUIT_NAME,
  SUIT_SYMBOL,
  goodSuit,
} from '../engine/cards';
import { type Call, bidRank, level, strain, isBid } from '../engine/auction';
import { cfg } from './config';

export interface Shows {
  hp: [number, number];
  len?: Partial<Record<Suit, number>>;
  forcing?: boolean;
  invite?: boolean;
  /** Fargen budet avtaler som trumf (brukes av Blackwood). */
  trump?: Suit;
  /** Hva slags dobling budet er. */
  dbl?: 'takeout' | 'negative' | 'support' | 'penalty';
}

export interface Knowledge {
  hpMin: number;
  hpMax: number;
  len: Record<Suit, number>;
}

export interface Ctx {
  /** Vår sides bud i rekkefølge, f.eks. '1D-1S'. Tom streng: vi har ikke meldt ennå. */
  key: string;
  /** Våre bud, med det hvert bud viste (fylles ut når situasjonen bygges). */
  ours: { call: Call; mine: boolean; shows?: Shows }[];
  me: Knowledge;
  partner: Knowledge;
  partnerLast?: Shows;
  partnerLastCall?: Call;
  myLastCall?: Call;
  myLast?: Shows;
}

export interface Rule {
  call: Call;
  meaning: string;
  detail?: string;
  shows: Shows;
  when: (h: HandInfo, c: Ctx) => boolean;
}

const r = (call: Call, meaning: string, shows: Shows, when: Rule['when'], detail?: string): Rule => ({
  call,
  meaning,
  shows,
  when,
  detail,
});
const between = (h: HandInfo, a: number, b: number) => h.hp >= a && h.hp <= b;
const MAJORS: Suit[] = ['S', 'H'];
const ORDER: Suit[] = ['C', 'D', 'H', 'S'];
const higher = (a: Suit, b: Suit) => ORDER.indexOf(a) > ORDER.indexOf(b);

/** Regelen om 20: hp + antall kort i de to lengste fargene. */
export const ruleOf20 = (h: HandInfo) => {
  const [a, b] = Object.values(h.len).sort((x, y) => y - x);
  return h.hp + a + b;
};

/** Minst 11 hp. Med 11 hp kreves minst 14 poeng (hp + lengdepoeng) eller regelen om 20. Kan settes til 12 hp. */
/** Poengkravet for åpning på 1-trinnet, slik det står i budforklaringen. */
const OPEN_HP = () => (cfg.minOpen === '11' ? '12–21 hp (11 med god fordeling)' : '12–21 hp');
export const openable = (h: HandInfo) =>
  h.hp >= 12 || (cfg.minOpen === '11' && h.hp === 11 && (h.hp + h.lp >= 14 || ruleOf20(h) >= 20));

/** Valg av minoråpning etter systemet: lengste minor; lik lengde gir 1♦, unntatt 3-3 og 3♦/2♣ som gir 1♣. */
export function minorOpening(h: HandInfo): 'C' | 'D' {
  const { C, D } = h.len;
  if (D === 3 && C === 2) return 'C';
  if (D === C) return D === 3 ? 'C' : 'D';
  return D > C ? 'D' : 'C';
}

const strong2C = (h: HandInfo) =>
  (h.balanced && between(h, 22, 23)) ||
  (h.hp >= 18 && SUITS_DESC.some((s) => h.len[s] >= 6 && goodSuit(h, s))) ||
  h.hp >= 24;

const gambling = (h: HandInfo) =>
  (['C', 'D'] as Suit[]).some(
    (m) =>
      h.len[m] === 7 &&
      h.top[m] === 3 &&
      !h.aces.some((s) => s !== m) &&
      !h.kings.some((s) => s !== m),
  );

// ---------- Åpningsbud ----------
const openings = (): Rule[] => [
  r('3N', 'Gambling: solid 7-korts minor uten ess eller konge ved siden', { hp: [9, 13] }, gambling,
    'Makker kan passe med stopp i de andre fargene, eller flykte til 4♣/5♣.'),
  r('2C', 'Sterk: 18–23 hp med god lang farge, eller balansert 22–23 hp', { hp: [18, 37], forcing: true },
    strong2C, 'Uspesifisert sterk åpning. Krav – makker må svare.'),
  r('2N', '20–21 hp, balansert', { hp: [20, 21] }, (h) => h.balanced && between(h, 20, 21)),
  r('1N', '15–17 hp, balansert', { hp: [15, 17] }, (h) => h.balanced && between(h, 15, 17),
    'Kan inneholde en 5-korts major.'),
  r('1S', `${OPEN_HP()}, minst 5 spar`, { hp: [11, 21], len: { S: 5 } },
    (h) => openable(h) && h.len.S >= 5 && h.len.S >= h.len.H),
  r('1H', `${OPEN_HP()}, minst 5 hjerter`, { hp: [11, 21], len: { H: 5 } }, (h) => openable(h) && h.len.H >= 5),
  r('1D', `${OPEN_HP()}, minst 4 ruter, ingen 5-korts major`, { hp: [11, 21], len: { D: 4 } },
    (h) => openable(h) && minorOpening(h) === 'D',
    'Med lik lengde i minor åpner du 1♦, unntatt med 3-3 (da 1♣).'),
  r('1C', `${OPEN_HP()}, ingen 5-korts major, vanligvis minst 3 kløver`, { hp: [11, 21] },
    (h) => openable(h) && minorOpening(h) === 'C',
    'Åpnes med lengste minor. Med 3-3 i minor åpner du også 1♣, og med 4-4-3-2 (3♦ og 2♣) kan 1♣ ha bare 2 kløver.'),
  r('2H', `Svak: 5–10 hp og 6 ${cfg.multi ? 'gode ' : ''}hjerter`, { hp: [5, 10], len: { H: 6 } },
    (h) => h.len.H === 6 && between(h, 5, 10) && (!cfg.multi || goodSuit(h, 'H')) && h.len.S < 4),
  r('2S', `Svak: 5–10 hp og 6 ${cfg.multi ? 'gode ' : ''}spar`, { hp: [5, 10], len: { S: 6 } },
    (h) => h.len.S === 6 && between(h, 5, 10) && (!cfg.multi || goodSuit(h, 'S')) && h.len.H < 4),
  cfg.multi
    ? r('2D', 'Multi: 5–10 hp og 6 hjerter eller 6 spar', { hp: [5, 10] },
        (h) => (h.len.H === 6 || h.len.S === 6) && between(h, 5, 10),
        'Brukes når fargen ikke er god nok til et naturlig svakt 2♥/2♠.')
    : r('2D', 'Svak: 5–10 hp og 6 ruter', { hp: [5, 10], len: { D: 6 } },
        (h) => h.len.D === 6 && between(h, 5, 10) && h.len.H < 4 && h.len.S < 4),
  ...MAJORS.map((s) => r(`4${s}`, `Sperre: minst 8 ${SUIT_NAME[s]}, under åpningsstyrke`, { hp: [2, 10], len: { [s]: 8 } },
    (h) => h.len[s] >= 8 && h.hp <= 10)),
  ...(['S', 'H', 'D', 'C'] as Suit[]).map((s) => r(`3${s}`, `Sperre: 2–8 hp og 7 ${SUIT_NAME[s]}`, { hp: [2, 8], len: { [s]: 7 } },
    (h) => h.len[s] >= 7 && between(h, 2, 8), 'Ingen krav til fargekvalitet i ditt system.')),
  r('P', 'Pass: for svak til å åpne', { hp: [0, 11] }, () => true),
];

// ---------- Svar på 1♣ / 1♦ ----------
function minorResponses(m: 'C' | 'D'): Rule[] {
  const noMajor = (h: HandInfo) => h.len.H < 4 && h.len.S < 4;
  const raiseLen = m === 'D' ? 4 : 5;
  const list: Rule[] = [
    r('2H', 'Sterk: 16+ hp og 6 gode hjerter', { hp: [16, 37], len: { H: 6 }, forcing: true },
      (h) => h.hp >= 16 && h.len.H >= 6 && goodSuit(h, 'H')),
    r('2S', 'Sterk: 16+ hp og 6 gode spar', { hp: [16, 37], len: { S: 6 }, forcing: true },
      (h) => h.hp >= 16 && h.len.S >= 6 && goodSuit(h, 'S')),
    r('P', 'Pass: 0–5 hp', { hp: [0, 5] }, (h) => h.hp <= 5),
  ];
  if (m === 'C')
    list.push(r('1D', '6+ hp, minst 4 ruter, ingen 4-korts major', { hp: [6, 37], len: { D: 4 }, forcing: true },
      (h) => h.len.D >= 4 && noMajor(h) && !(h.balanced && h.hp <= 10 && h.len.D === 4), 'Krav én runde.'));
  list.push(
    r('1H', '6+ hp, minst 4 hjerter', { hp: [6, 37], len: { H: 4 }, forcing: true },
      (h) => h.len.H >= 4 && (h.len.H > h.len.S || (h.len.H === 4 && h.len.S === 4)),
      'Krav én runde. Med 4-4 i major melder du 1♥ først.'),
    r('1S', '6+ hp, minst 4 spar', { hp: [6, 37], len: { S: 4 }, forcing: true }, (h) => h.len.S >= 4,
      'Krav én runde. Vis en 4-korts major før du melder NT eller støtter minor.'),
    r('3N', '13–15 hp, balansert, ingen 4-korts major', { hp: [13, 15] },
      (h) => h.balanced && between(h, 13, 15) && noMajor(h)),
    r('2N', '11–12 hp, balansert, ingen 4-korts major', { hp: [11, 12], invite: true },
      (h) => h.balanced && between(h, 11, 12) && noMajor(h), 'Invitt til 3NT.'),
    r(`3${m}`, `11–12 hp, minst ${raiseLen} ${SUIT_NAME[m]}`, { hp: [11, 12], len: { [m]: raiseLen }, invite: true },
      (h) => h.len[m] >= raiseLen && between(h, 11, 12) && noMajor(h), 'Invitt. Ikke omvendt minor i ditt system.'),
    r(`2${m}`, `6–10 hp, minst ${raiseLen} ${SUIT_NAME[m]}`, { hp: [6, 10], len: { [m]: raiseLen } },
      (h) => h.len[m] >= raiseLen && between(h, 6, 10) && noMajor(h), 'Enkel høyning. Ikke omvendt minor i ditt system.'),
  );
  if (m === 'D')
    list.push(r('2C', '10+ hp, minst 4 kløver', { hp: [10, 37], len: { C: 4 }, forcing: true },
      (h) => h.hp >= 10 && h.len.C >= 4, 'Krav, men ikke utgangskrav i ditt system.'));
  list.push(
    r('1N', '6–10 hp, ingen 4-korts major', { hp: [6, 10] }, (h) => between(h, 6, 10)),
    r('3N', '13–15 hp, ingen 4-korts major', { hp: [13, 15] }, (h) => between(h, 13, 15)),
    r('2N', '11–12 hp, ingen 4-korts major', { hp: [11, 12], invite: true }, (h) => between(h, 11, 12)),
  );
  return list;
}

// ---------- Svar på 1♥ / 1♠ ----------
function majorResponses(M: 'H' | 'S'): Rule[] {
  const fit = (h: HandInfo) => h.len[M];
  const n = SUIT_NAME[M];
  const list: Rule[] = [
    r('P', 'Pass: 0–5 hp', { hp: [0, 5] }, (h) => h.hp <= 5),
    r(`3${M}`, `Invitt: 11–12 hp og minst 4 ${n}`, { hp: [11, 12], len: { [M]: 4 }, invite: true, trump: M },
      (h) => fit(h) >= 4 && between(h, 11, 12)),
    r(`4${M}`, `Sperre: 0–9 hp og minst 5 ${n}`, { hp: [0, 9], len: { [M]: 5 }, trump: M },
      (h) => fit(h) >= 5 && h.hp <= 9),
    r(`2${M}`, `6–10 hp og minst 3 ${n}`, { hp: [6, 10], len: { [M]: 3 }, trump: M },
      (h) => between(h, 6, 10) && (fit(h) >= 4 || (fit(h) === 3 && !(M === 'H' && h.len.S >= 4)))),
  ];
  if (M === 'H') {
    list.push(
      r('2S', 'Sterk: 16+ hp og 6 gode spar', { hp: [16, 37], len: { S: 6 }, forcing: true },
        (h) => h.hp >= 16 && h.len.S >= 6 && goodSuit(h, 'S')),
      r('1S', '6+ hp, minst 4 spar', { hp: [6, 37], len: { S: 4 }, forcing: true },
        (h) => h.len.S >= 4, 'Krav én runde.'),
    );
  }
  for (const s of ['C', 'D'] as Suit[])
    list.push(r(`3${s}`, `Sterk: 16+ hp og 6 gode ${SUIT_NAME[s]}`, { hp: [16, 37], len: { [s]: 6 }, forcing: true },
      (h) => h.hp >= 16 && h.len[s] >= 6 && goodSuit(h, s) && fit(h) < 3));
  list.push(
    r('2N', '11 hp uten tilpass', { hp: [11, 11], invite: true },
      (h) => h.balanced && h.hp === 11 && fit(h) < 3, 'Invitt til 3NT. Benekter 3-korts støtte.'),
    r('3N', '12–15 hp uten tilpass', { hp: [12, 15] },
      (h) => h.balanced && between(h, 12, 15) && fit(h) < 3, 'Balansert, ingen 3-korts støtte.'),
  );
  if (M === 'S')
    list.push(r('2H', '10+ hp, minst 5 hjerter', { hp: [10, 37], len: { H: 5 }, forcing: true },
      (h) => h.hp >= 10 && h.len.H >= 5, 'Krav. Ikke utgangskrav i ditt system.'));
  list.push(
    r('2D', '10+ hp, minst 4 ruter', { hp: [10, 37], len: { D: 4 }, forcing: true },
      (h) => h.hp >= 10 && h.len.D >= 4 && h.len.D > h.len.C, 'Krav. Ikke utgangskrav i ditt system.'),
    r('2C', '10+ hp, normalt minst 4 kløver', { hp: [10, 37], len: { C: 3 }, forcing: true },
      (h) => h.hp >= 10 && h.len.C >= 3, 'Krav. Ikke utgangskrav i ditt system.'),
    r('1N', '6–10 hp, ikke krav', { hp: [6, 10] }, (h) => between(h, 6, 10),
      'Viser ikke tilpass som er godt nok for en høyning.'),
  );
  return list;
}

// ---------- Svar på 1NT ----------
const smolenHand = (h: HandInfo) =>
  h.hp >= 10 && ((h.len.H === 5 && h.len.S === 4) || (h.len.S === 5 && h.len.H === 4));
/** Slaminteresse med lang minor mot 1NT: god farge og minst 16 poeng (hp + lengdepoeng), altså minst 31 sammen. */
const minorSlamTry = (h: HandInfo, m: 'C' | 'D') => goodSuit(h, m) && h.hp + h.lp >= 16;
const ntResponses = (): Rule[] => [
  r('2D', 'Overføring: minst 5 hjerter', { hp: [0, 37], len: { H: 5 } },
    (h) => h.len.H >= 5 && h.len.H > h.len.S && !(cfg.smolen && smolenHand(h)), 'Åpner melder 2♥. Du kan ha alt fra 0 hp.'),
  r('2H', 'Overføring: minst 5 spar', { hp: [0, 37], len: { S: 5 } },
    (h) => h.len.S >= 5 && h.len.S >= h.len.H && !(cfg.smolen && smolenHand(h)), 'Åpner melder 2♠. Du kan ha alt fra 0 hp.'),
  r('2C', 'Stayman: spør etter 4-korts major, 8+ hp', { hp: [8, 37], forcing: true },
    (h) => h.hp >= 8 && (h.len.H >= 4 || h.len.S >= 4 || (cfg.minorTransfers && between(h, 8, 9))),
    cfg.minorTransfers
      ? 'Åpner svarer 2♦ (ingen major), 2♥ eller 2♠. Brukes også med 8–9 hp uten major for å invitere med 2NT.'
      : 'Åpner svarer 2♦ (ingen major), 2♥ eller 2♠.'),
  ...(cfg.minorTransfers
    ? [
        r('2S', 'Overføring: minst 6 kløver – svak (0–7 hp) eller slaminteresse', { hp: [0, 37], len: { C: 6 } },
          (h) => h.len.C >= 6 && (h.hp <= 7 || minorSlamTry(h, 'C')),
          'Åpner melder 3♣. Med svak hånd passer du. Med slaminteresse er kløver avtalt som trumf, og 4NT er Blackwood.'),
        r('2N', 'Overføring: minst 6 ruter – svak (0–7 hp) eller slaminteresse', { hp: [0, 37], len: { D: 6 } },
          (h) => h.len.D >= 6 && (h.hp <= 7 || minorSlamTry(h, 'D')),
          'Åpner melder 3♦. Med svak hånd passer du. Med slaminteresse er ruter avtalt som trumf, og 4NT er Blackwood.'),
      ]
    : [r('2N', 'Invitt: 8–9 hp, ingen 4-korts major', { hp: [8, 9], invite: true }, (h) => between(h, 8, 9),
        'Åpner melder 3NT med maksimum, ellers pass.')]),
  r('3N', '10–15 hp, ingen 4-korts major', { hp: [10, 15] }, (h) => between(h, 10, 15)),
  r('P', 'Pass: 0–7 hp', { hp: [0, 7] }, (h) => h.hp <= 7),
];

const NT_REBIDS: Record<string, Rule[]> = {
  '1N-2C': [
    r('2H', 'Minst 4 hjerter (kan også ha 4 spar)', { hp: [15, 17], len: { H: 4 } }, (h) => h.len.H >= 4),
    r('2S', 'Minst 4 spar, ikke 4 hjerter', { hp: [15, 17], len: { S: 4 } }, (h) => h.len.S >= 4),
    r('2D', 'Ingen 4-korts major', { hp: [15, 17] }, () => true),
  ],
  '1N-2D': [r('2H', 'Fullfører overføringen', { hp: [15, 17] }, () => true)],
  '1N-2H': [r('2S', 'Fullfører overføringen', { hp: [15, 17] }, () => true)],
  '1N-2S': [r('3C', 'Fullfører overføringen til kløver', { hp: [15, 17] }, () => true)],
  '1N-2N': [r('3D', 'Fullfører overføringen til ruter', { hp: [15, 17] }, () => true)],
  ...Object.fromEntries((['C', 'D'] as const).map((m) => [`1N-${m === 'C' ? '2S' : '2N'}-3${m}`, [
    r('P', 'Pass: svak hånd (0–7 hp)', { hp: [0, 7] }, (h) => h.hp <= 7),
    r('4N', `Blackwood med ${SUIT_NAME[m]} som trumf: spør etter nøkkelkort`, { hp: [8, 37], trump: m }, () => true,
      `Mangler dere høyst ett nøkkelkort, melder du 6${SUIT_SYMBOL[m]}.`),
  ]])),
  '1N-2C-2D': [
    r('3H', 'Smolen: 4 hjerter og 5 spar, utgangskrav', { hp: [10, 37], len: { H: 4, S: 5 }, forcing: true },
      (h) => h.hp >= 10 && h.len.H === 4 && h.len.S === 5, 'Åpner melder 3♠ med 3 spar, ellers 3NT.'),
    r('3S', 'Smolen: 4 spar og 5 hjerter, utgangskrav', { hp: [10, 37], len: { S: 4, H: 5 }, forcing: true },
      (h) => h.hp >= 10 && h.len.S === 4 && h.len.H === 5, 'Åpner melder 4♥ med 3 hjerter, ellers 3NT.'),
    r('2N', 'Invitt: 8–9 hp', { hp: [8, 9], invite: true }, (h) => between(h, 8, 9)),
    r('3N', '10–15 hp', { hp: [10, 15] }, (h) => between(h, 10, 15)),
  ],
  '1N-2C-2D-3H': [
    r('3S', 'Minst 3 spar', { hp: [15, 17], len: { S: 3 }, trump: 'S' }, (h) => h.len.S >= 3),
    r('3N', 'Bare 2 spar', { hp: [15, 17] }, () => true),
  ],
  '1N-2C-2D-3S': [
    r('4H', 'Minst 3 hjerter', { hp: [15, 17], len: { H: 3 }, trump: 'H' }, (h) => h.len.H >= 3),
    r('3N', 'Bare 2 hjerter', { hp: [15, 17] }, () => true),
  ],
};
for (const [M, other] of [['H', 'S'], ['S', 'H']] as const) {
  const n = SUIT_NAME[M];
  NT_REBIDS[`1N-2C-2${M}`] = [
    r(`4${M}`, `10–15 hp og 4 ${n}`, { hp: [10, 15], len: { [M]: 4 }, trump: M }, (h) => h.len[M] >= 4 && between(h, 10, 15)),
    r(`3${M}`, `Invitt: 8–9 hp og 4 ${n}`, { hp: [8, 9], len: { [M]: 4 }, invite: true, trump: M },
      (h) => h.len[M] >= 4 && between(h, 8, 9)),
    ...(M === 'H'
      ? [r('2S', `Invitt: 8–9 hp og 4 ${SUIT_NAME[other]}, ikke 4 ${n}`, { hp: [8, 9], len: { S: 4 }, invite: true },
          (h) => h.len.S >= 4 && between(h, 8, 9))]
      : []),
    r('2N', `Invitt: 8–9 hp, ikke 4 ${n}`, { hp: [8, 9], invite: true }, (h) => between(h, 8, 9)),
    r('3N', `10–15 hp, ikke 4 ${n}`, { hp: [10, 15] }, (h) => between(h, 10, 15)),
  ];
  const t = M === 'H' ? '2D' : '2H';
  NT_REBIDS[`1N-${t}-2${M}`] = [
    r('P', 'Pass: svak hånd, 0–7 hp', { hp: [0, 7] }, (h) => h.hp <= 7),
    r(`4${M}`, `10–15 hp og minst 6 ${n}`, { hp: [10, 15], len: { [M]: 6 }, trump: M }, (h) => h.len[M] >= 6 && between(h, 10, 15)),
    r(`3${M}`, `Invitt: 8–9 hp og minst 6 ${n}`, { hp: [8, 9], len: { [M]: 6 }, invite: true, trump: M },
      (h) => h.len[M] >= 6 && between(h, 8, 9)),
    r('2N', `Invitt: 8–9 hp og 5 ${n}`, { hp: [8, 9], invite: true }, (h) => between(h, 8, 9)),
    r('3N', `10–15 hp og 5 ${n} – åpner velger`, { hp: [10, 15] }, (h) => between(h, 10, 15)),
  ];
  NT_REBIDS[`1N-${t}-2${M}-2N`] = [
    r(`4${M}`, `Maks (17) og 3 ${n}`, { hp: [16, 17], len: { [M]: 3 }, trump: M }, (h) => h.hp >= 16 && h.len[M] >= 3),
    r(`3${M}`, `Minimum og 3 ${n}`, { hp: [15, 15], len: { [M]: 3 }, trump: M }, (h) => h.len[M] >= 3),
    r('3N', `Maks, bare 2 ${n}`, { hp: [16, 17] }, (h) => h.hp >= 16),
    r('P', `Minimum, bare 2 ${n}`, { hp: [15, 15] }, () => true),
  ];
  NT_REBIDS[`1N-${t}-2${M}-3N`] = [
    r(`4${M}`, `Minst 3 ${n}`, { hp: [15, 17], len: { [M]: 3 }, trump: M }, (h) => h.len[M] >= 3),
    r('P', `Bare 2 ${n}`, { hp: [15, 17] }, () => true),
  ];
}

// ---------- Svar på 2NT ----------
const TWO_NT: Record<string, Rule[]> = {
  '2N': [
    r('3D', 'Overføring: minst 5 hjerter', { hp: [0, 37], len: { H: 5 } }, (h) => h.len.H >= 5 && h.len.H > h.len.S),
    r('3H', 'Overføring: minst 5 spar', { hp: [0, 37], len: { S: 5 } }, (h) => h.len.S >= 5),
    r('3C', 'Stayman: spør etter 4-korts major', { hp: [4, 37], forcing: true }, (h) => h.hp >= 4 && (h.len.H >= 4 || h.len.S >= 4)),
    r('3S', 'Overføring: minst 6 kløver – svak (0–3 hp) eller slaminteresse (9+ hp)', { hp: [0, 37], len: { C: 6 } },
      (h) => h.len.C >= 6 && (h.hp <= 3 || h.hp >= 9),
      'Åpner melder 4♣. Med svak hånd passer du. Med slaminteresse er kløver avtalt som trumf, og 4NT er Blackwood.'),
    r('3N', '4–10 hp, ingen 4-korts major', { hp: [4, 10] }, (h) => between(h, 4, 10)),
    r('P', 'Pass: 0–3 hp', { hp: [0, 3] }, (h) => h.hp <= 3),
  ],
  '2N-3C': [
    r('3H', 'Minst 4 hjerter', { hp: [20, 21], len: { H: 4 } }, (h) => h.len.H >= 4),
    r('3S', 'Minst 4 spar, ikke 4 hjerter', { hp: [20, 21], len: { S: 4 } }, (h) => h.len.S >= 4),
    r('3D', 'Ingen 4-korts major', { hp: [20, 21] }, () => true),
  ],
  '2N-3D': [r('3H', 'Fullfører overføringen', { hp: [20, 21] }, () => true)],
  '2N-3H': [r('3S', 'Fullfører overføringen', { hp: [20, 21] }, () => true)],
  '2N-3S': [r('4C', 'Fullfører overføringen', { hp: [20, 21] }, () => true)],
  '2N-3S-4C': [
    r('P', 'Pass: svak hånd (0–3 hp)', { hp: [0, 3] }, (h) => h.hp <= 3),
    r('4N', 'Blackwood med kløver som trumf: spør etter nøkkelkort', { hp: [9, 37], trump: 'C' }, (h) => h.hp >= 9,
      'Dere har minst 29 hp sammen og ti kløver. Mangler dere høyst ett nøkkelkort, melder du 6♣.'),
  ],
};

// ---------- Videre etter overføring til major (1NT og 2NT) ----------
// Svarer viser en sidefarge (naturlig, krav), inviterer kvantitativt med 4NT, eller melder slem direkte.
for (const M of MAJORS) {
  const n = SUIT_NAME[M];
  const side = (['C', 'D', ...(M === 'S' ? ['H'] : [])] as Suit[]);
  const balanced5 = (h: HandInfo) => h.balanced && h.len[M] === 5;

  // Etter 1NT: ny farge på 3-trinnet er naturlig og krav til utgang
  const t1 = M === 'H' ? '2D' : '2H';
  const k1 = `1N-${t1}-2${M}`;
  const last = NT_REBIDS[k1].pop()!; // 3NT (10–15 hp) skal komme sist
  for (const m of side.filter((x) => x !== 'H'))
    NT_REBIDS[k1].push(
      r(`3${m}`, `Naturlig: 5 ${n} og minst 4 ${SUIT_NAME[m]}, 10+ hp, krav til utgang`, { hp: [10, 37], len: { [M]: 5, [m]: 4 }, forcing: true },
        (h) => h.len[m] >= 4 && h.hp >= 10, `Åpner melder 3${SUIT_SYMBOL[M]} med 3 ${n}, ellers 3NT.`),
    );
  NT_REBIDS[k1].push(
    r('4N', `Kvantitativ: 16–17 hp og 5 ${n}`, { hp: [16, 17], invite: true }, (h) => balanced5(h) && between(h, 16, 17),
      'Ikke Blackwood: åpner melder 6NT med maksimum, ellers pass.'),
    last,
  );
  for (const m of side.filter((x) => x !== 'H'))
    NT_REBIDS[`${k1}-3${m}`] = [
      r(`3${M}`, `Minst 3 ${n}`, { hp: [15, 17], len: { [M]: 3 }, trump: M }, (h) => h.len[M] >= 3),
      r('3N', `Bare 2 ${n}`, { hp: [15, 17] }, () => true),
    ];

  // Etter 2NT: ny farge på 4-trinnet er naturlig med slaminteresse
  const t2 = M === 'H' ? '3D' : '3H';
  const k2 = `2N-${t2}-3${M}`;
  TWO_NT[k2] = [
    r('P', 'Pass: 0–3 hp', { hp: [0, 3] }, (h) => h.hp <= 3),
    r(`4${M}`, `Utgang: 4–10 hp og minst 6 ${n}`, { hp: [4, 10], len: { [M]: 6 }, trump: M }, (h) => h.len[M] >= 6 && h.hp <= 10),
    ...side.map((m) =>
      r(`4${m}`, `Naturlig: 5 ${n} og minst 4 ${SUIT_NAME[m]}, slaminteresse (11+ hp)`, { hp: [11, 37], len: { [M]: 5, [m]: 4 }, forcing: true },
        (h) => h.len[m] >= 4 && h.hp >= 11,
        `Krav. Åpner melder 4${SUIT_SYMBOL[M]} med 3 ${n} – da er trumf avtalt, og 4NT etterpå er Blackwood. Uten tilpass melder åpner 4NT.`)),
    r('4N', `Kvantitativ: 11–12 hp og 5 ${n}`, { hp: [11, 12], invite: true }, (h) => balanced5(h) && between(h, 11, 12),
      'Ikke Blackwood (trumf er ikke avtalt): åpner melder 6NT med maksimum, ellers pass.'),
    r('6N', `Lilleslem: 13–15 hp og 5 ${n}`, { hp: [13, 15] }, (h) => balanced5(h) && between(h, 13, 15)),
    r('3N', `4–10 hp og 5 ${n} – åpner velger`, { hp: [4, 10] }, (h) => between(h, 4, 10),
      `Åpner melder 4${SUIT_SYMBOL[M]} med 3 ${n}, ellers pass.`),
  ];
  for (const m of side)
    TWO_NT[`${k2}-4${m}`] = [
      r(`4${M}`, `Tilpass: minst 3 ${n}`, { hp: [20, 21], len: { [M]: 3 }, trump: M }, (h) => h.len[M] >= 3,
        'Trumf er avtalt. Svarer kan nå spørre etter ess med 4NT (Blackwood).'),
      r('4N', `Ikke tilpass i ${n}: 2 ${n}`, { hp: [20, 21], invite: true }, () => true,
        'Ikke Blackwood: svarer melder 6NT med god hånd, ellers pass.'),
    ];
  TWO_NT[`${k2}-3N`] = [
    r(`4${M}`, `Minst 3 ${n}`, { hp: [20, 21], len: { [M]: 3 }, trump: M }, (h) => h.len[M] >= 3),
    r('P', `Bare 2 ${n}`, { hp: [20, 21] }, () => true),
  ];
}

// ---------- Svar på 2♣ (ess-svar) ----------
const twoClubResponses = (): Rule[] => cfg.twoClubResponses === 'vent' ? [
  ...(['H', 'S', 'C', 'D'] as Suit[]).map((x) =>
    r(`${x === 'H' || x === 'S' ? 2 : 3}${x}`, `Positivt: 8+ hp og minst 5 gode ${SUIT_NAME[x]}`, { hp: [8, 37], len: { [x]: 5 }, forcing: true },
      (h) => h.hp >= 8 && h.len[x] >= 5 && goodSuit(h, x))),
  r('2N', 'Positivt: 8+ hp, balansert', { hp: [8, 37], forcing: true }, (h) => h.hp >= 8 && h.balanced),
  r('2D', 'Venter: under 8 hp eller ingen god farge', { hp: [0, 12] }, () => true, 'Åpner beskriver hånden sin videre.'),
] : [
  r('2N', 'To ess', { hp: [8, 37] }, (h) => h.aces.length >= 2),
  r('2H', 'Ess i hjerter', { hp: [4, 37] }, (h) => h.aces.includes('H')),
  r('2S', 'Ess i spar', { hp: [4, 37] }, (h) => h.aces.includes('S')),
  r('3C', 'Ess i kløver', { hp: [4, 37] }, (h) => h.aces.includes('C')),
  r('3D', 'Ess i ruter', { hp: [4, 37] }, (h) => h.aces.includes('D')),
  r('2D', 'Ingen ess', { hp: [0, 12] }, () => true, 'Ess-svar: du svarer i fargen der du har ess.'),
];

// ---------- Svar på svake tobud og Multi ----------
function weakTwoResponses(M: 'H' | 'S'): Rule[] {
  const n = SUIT_NAME[M];
  return [
    r('2N', 'Sterk forespørsel: 16+ hp', { hp: [16, 37], forcing: true }, (h) => h.hp >= 16 && h.len[M] < 3,
      'Åpner melder 3 i fargen med minimum, 4 med maksimum.'),
    r(`4${M}`, `Utgang: 4-korts støtte, eller 16+ hp med 3 ${n}`, { hp: [0, 37], len: { [M]: 3 }, trump: M },
      (h) => h.len[M] >= 4 || (h.len[M] >= 3 && h.hp >= 16)),
    r(`3${M}`, `Sperre: 3 ${n}, ikke invitt`, { hp: [0, 15], len: { [M]: 3 }, trump: M }, (h) => h.len[M] >= 3),
    r('P', 'Pass', { hp: [0, 15] }, () => true),
  ];
}
function weakTwoDiamondResponses(): Rule[] {
  return [
    r('2N', 'Sterk forespørsel: 16+ hp', { hp: [16, 37], forcing: true }, (h) => h.hp >= 16,
      'Åpner melder 3♦ med minimum, 3NT med maksimum.'),
    r('3D', 'Sperre: 3 ruter, ikke invitt', { hp: [0, 15], len: { D: 3 }, trump: 'D' }, (h) => h.len.D >= 3),
    r('P', 'Pass', { hp: [0, 15] }, () => true),
  ];
}
const WEAK_2D_ASK: Rule[] = [
  r('3N', 'Maksimum (8–10 hp)', { hp: [8, 10] }, (h) => h.hp >= 8),
  r('3D', 'Minimum (5–7 hp)', { hp: [5, 7] }, () => true),
];

const MULTI: Record<string, Rule[]> = {
  '2D': [
    r('2N', 'Sterk forespørsel: 16+ hp', { hp: [16, 37], forcing: true }, (h) => h.hp >= 16,
      'Åpner viser fargen sin: 3♥/3♠ med minimum, 4♥/4♠ med maksimum.'),
    r('2H', 'Pass eller korriger: spill 2♥ hvis åpner har hjerter', { hp: [0, 15] }, (h) => h.len.H >= 3 || h.len.H >= h.len.S,
      'Har åpner spar, melder han 2♠.'),
    r('2S', 'Pass eller korriger: spill 2♠ hvis åpner har spar', { hp: [0, 15] }, () => true,
      'Har åpner hjerter, melder han 3♥.'),
  ],
  '2D-2H': [
    r('P', 'Har hjerter', { hp: [5, 10], len: { H: 6 } }, (h) => h.len.H === 6),
    r('2S', 'Har spar', { hp: [5, 10], len: { S: 6 } }, () => true),
  ],
  '2D-2S': [
    r('P', 'Har spar', { hp: [5, 10], len: { S: 6 } }, (h) => h.len.S === 6),
    r('3H', 'Har hjerter', { hp: [5, 10], len: { H: 6 } }, () => true),
  ],
  '2D-2N': [
    r('4H', 'Maks (8–10 hp) med hjerter', { hp: [8, 10], len: { H: 6 } }, (h) => h.len.H === 6 && h.hp >= 8),
    r('4S', 'Maks (8–10 hp) med spar', { hp: [8, 10], len: { S: 6 } }, (h) => h.len.S === 6 && h.hp >= 8),
    r('3H', 'Minimum med hjerter', { hp: [5, 7], len: { H: 6 } }, (h) => h.len.H === 6),
    r('3S', 'Minimum med spar', { hp: [5, 7], len: { S: 6 } }, () => true),
  ],
};
for (const M of MAJORS)
  MULTI[`2${M}-2N`] = [
    r(`4${M}`, 'Maksimum (8–10 hp)', { hp: [8, 10] }, (h) => h.hp >= 8),
    r(`3${M}`, 'Minimum (5–7 hp)', { hp: [5, 7] }, () => true),
  ];

// ---------- Åpners gjenmelding etter svar på 1-trinnet ----------
export function openerRebid(o: Call, resp: Call): Rule[] | null {
  if (!isBid(resp) || level(o) !== 1 || strain(o) === 'N') return null;
  const os = strain(o) as Suit;
  const rs = strain(resp);
  const rl = level(resp);
  const on = SUIT_NAME[os];
  const list: Rule[] = [];
  const ownRebids = () => {
    list.push(
      r(`3${os}`, `15–17 hp og minst 6 ${on}`, { hp: [15, 17], len: { [os]: 6 }, invite: true },
        (h) => h.len[os] >= 6 && between(h, 15, 17)),
      r(`2${os}`, `11–14 hp og minst 6 ${on}`, { hp: [11, 14], len: { [os]: 6 } }, (h) => h.len[os] >= 6 && h.hp <= 14),
    );
  };
  const newSuits = (exclude: Strain) => {
    for (const x of ORDER) {
      if (x === os || x === exclude) continue;
      if (higher(x, os))
        list.push(r(`2${x}`, `Revers: 16+ hp og minst 4 ${SUIT_NAME[x]}`, { hp: [16, 21], len: { [x]: 4 }, forcing: true },
          (h) => h.len[x] >= 4 && h.hp >= 16));
      else
        list.push(r(`2${x}`, `11–17 hp og minst 4 ${SUIT_NAME[x]}`, { hp: [11, 17], len: { [x]: 4 } },
          (h) => h.len[x] >= 4 && h.hp <= 17));
    }
  };

  if (resp === '1N') {
    list.push(r('2N', 'Invitt: 18–19 hp, balansert', { hp: [18, 19], invite: true }, (h) => h.balanced && between(h, 18, 19)));
    ownRebids();
    list.push(r('P', 'Pass: minimum, balansert', { hp: [11, 14] }, (h) => h.balanced && h.hp <= 14));
    newSuits('N');
    list.push(
      r(`2${os}`, `Minimum med 5 ${on}`, { hp: [11, 14], len: { [os]: 5 } }, (h) => h.len[os] >= 5),
      r('P', 'Pass: minimum', { hp: [11, 14] }, () => true),
    );
    return list;
  }
  if (rs === os && rl === 2) {
    if (MAJORS.includes(os)) {
      list.push(
        r(`4${os}`, 'Utgang: 18+ poeng', { hp: [18, 21], trump: os }, (h) => h.hp + h.lp >= 18),
        r(`3${os}`, 'Invitt: 15–17 hp', { hp: [15, 17], invite: true, trump: os }, (h) => h.hp + h.lp >= 15),
      );
    } else
      list.push(
        r('3N', '18–19 hp, balansert', { hp: [18, 19] }, (h) => h.balanced && h.hp >= 18),
        r(`3${os}`, 'Invitt: 16+ hp', { hp: [16, 21], invite: true, trump: os }, (h) => h.hp + h.lp >= 17),
      );
    list.push(r('P', 'Pass: 11–14 hp, ingen utgangssjanse', { hp: [11, 14] }, () => true));
    return list;
  }
  if (rs === os && rl === 3) {
    list.push(
      MAJORS.includes(os)
        ? r(`4${os}`, 'Takker ja til invitten: 14+ hp', { hp: [14, 21], trump: os }, (h) => h.hp + h.lp >= 14)
        : r('3N', 'Takker ja til invitten: 14+ hp', { hp: [14, 21] }, (h) => h.hp >= 14),
      r('P', 'Takker nei: minimum', { hp: [11, 13] }, () => true),
    );
    return list;
  }
  if (resp === '2N') {
    if (MAJORS.includes(os)) {
      list.push(
        r(`4${os}`, `14+ hp og minst 6 ${on}`, { hp: [14, 21], len: { [os]: 6 } }, (h) => h.len[os] >= 6 && h.hp >= 14),
        r(`3${os}`, `Minimum og minst 6 ${on}`, { hp: [11, 13], len: { [os]: 6 } }, (h) => h.len[os] >= 6),
      );
    }
    list.push(
      r('3N', 'Takker ja: 14+ hp', { hp: [14, 21] }, (h) => h.hp >= 14),
      r('P', 'Takker nei: minimum', { hp: [11, 13] }, () => true),
    );
    return list;
  }
  if (resp === '3N') return [r('P', 'Pass: kontrakten er funnet', { hp: [11, 21] }, () => true)];

  if (rl === 1) {
    const y = rs as Suit;
    const yn = SUIT_NAME[y];
    if (MAJORS.includes(y)) {
      list.push(
        r(`4${y}`, `18–19 hp og 4 ${yn}`, { hp: [18, 21], len: { [y]: 4 }, trump: y }, (h) => h.len[y] >= 4 && h.hp + h.lp >= 18),
        r(`3${y}`, `Invitt: 15–17 hp og 4 ${yn}`, { hp: [15, 17], len: { [y]: 4 }, invite: true, trump: y },
          (h) => h.len[y] >= 4 && h.hp + h.lp >= 15),
        r(`2${y}`, `11–14 hp og 4 ${yn}`, { hp: [11, 14], len: { [y]: 4 }, trump: y }, (h) => h.len[y] >= 4),
      );
    }
    if (y === 'D') list.push(r('1H', '11–21 hp og 4 hjerter', { hp: [11, 21], len: { H: 4 } }, (h) => h.len.H >= 4));
    if (y === 'D' || y === 'H') list.push(r('1S', '11–21 hp og 4 spar', { hp: [11, 21], len: { S: 4 } }, (h) => h.len.S >= 4));
    list.push(
      r('1N', '12–14 hp, balansert', { hp: [11, 14] }, (h) => h.balanced && h.hp <= 14),
      r('2N', '18–19 hp, balansert', { hp: [18, 19], invite: true }, (h) => h.balanced && between(h, 18, 19)),
    );
    if (y === 'D') list.push(r('2D', '11–14 hp og 4 ruter', { hp: [11, 14], len: { D: 4 } }, (h) => h.len.D >= 4 && h.hp <= 14));
    ownRebids();
    newSuits(y);
    list.push(
      r(`2${os}`, `Minimum med 5 ${on}`, { hp: [11, 14], len: { [os]: 5 } }, (h) => h.len[os] >= 5),
      r('1N', 'Minimum', { hp: [11, 14] }, (h) => h.hp <= 14),
      r(`2${os}`, `Viser ${on} igjen`, { hp: [11, 21] }, () => true),
    );
    return list;
  }
  if (rl === 2 && rs !== 'N' && rs !== os && higher(os, rs as Suit)) {
    const y = rs as Suit;
    list.push(
      r(`3${y}`, `Støtte: minst 4 ${SUIT_NAME[y]}`, { hp: [11, 17], len: { [y]: 4 } }, (h) => h.len[y] >= 4),
      r('3N', '18–19 hp, balansert', { hp: [18, 19] }, (h) => h.balanced && h.hp >= 18),
      r('2N', '12–14 hp, balansert', { hp: [11, 14] }, (h) => h.balanced && h.hp <= 14),
    );
    ownRebids();
    for (const x of ORDER) {
      if (x === os || x === y || higher(x, os)) continue;
      if (higher(x, y))
        list.push(r(`2${x}`, `Minst 4 ${SUIT_NAME[x]}`, { hp: [11, 17], len: { [x]: 4 } }, (h) => h.len[x] >= 4));
      else
        list.push(r(`3${x}`, `15+ hp og minst 4 ${SUIT_NAME[x]}`, { hp: [15, 21], len: { [x]: 4 }, forcing: true },
          (h) => h.len[x] >= 4 && h.hp >= 15, 'Krav.'));
    }
    list.push(r(`2${os}`, `Viser ${on} igjen`, { hp: [11, 21] }, () => true));
    return list;
  }
  return null;
}

// ---------- Åpners gjenmelding etter 2♣ ----------
export function twoClubRebid(): Rule[] {
  const list: Rule[] = [
    r('2N', '22–23 hp, balansert', { hp: [22, 23] }, (h) => h.balanced && between(h, 22, 23), 'Ikke krav.'),
    r('3N', '22–23 hp, balansert', { hp: [22, 23] }, (h) => h.balanced && between(h, 22, 23)),
  ];
  for (const s of SUITS_DESC) {
    for (const lvl of [2, 3, 4])
      list.push(r(`${lvl}${s}`, `Naturlig: 18+ hp og minst 5 ${SUIT_NAME[s]}`, { hp: [18, 37], len: { [s]: 5 }, forcing: true },
        (h) => h.longest === s, 'Krav.'));
  }
  return list;
}

/** Svarers neste bud etter 2♣ – svar – åpners fargebud: vis en lang farge, støtt åpners farge, eller meld grand. */
function twoClubResponderRebid(rebid: Call): Rule[] | null {
  if (!isBid(rebid) || strain(rebid) === 'N') return null;
  const os = strain(rebid) as Suit;
  const on = SUIT_NAME[os];
  const above = (x: Strain) => (bidRank(`${level(rebid)}${x}`) > bidRank(rebid) ? level(rebid) : level(rebid) + 1);
  const list: Rule[] = [];
  for (const x of ORDER) {
    if (x === os) continue;
    const lvl = above(x);
    if (lvl > 3) continue;
    list.push(
      r(`${lvl}${x}`, `Naturlig: minst 5 ${SUIT_NAME[x]}`, { hp: [0, 37], len: { [x]: 5 }, forcing: true },
        (h) => h.len[x] >= 5 && (h.len[x] >= 6 || h.len[os] < 3),
        `Krav. Med 6–7 kort kan du gjenta fargen senere, også over 3NT.`),
    );
  }
  list.push(
    r(`${level(rebid) + 1}${os}`, `Støtte: minst 3 ${on}`, { hp: [0, 37], len: { [os]: 3 }, trump: os, forcing: true },
      (h) => h.len[os] >= 3, 'Trumf er avtalt. Åpner kan spørre etter ess med 4NT.'),
  );
  const nt = level(rebid) === 2 ? '2N' : '3N';
  list.push(r(nt, `Ingen tilpass og ingen lang farge`, { hp: [0, 37] }, () => true));
  return list;
}

/** Alle regler for en situasjon. Returnerer null hvis systemet ikke har avtaler her. */
export function rulesFor(key: string): Rule[] | null {
  if (key === '') return openings();
  if (key === '1C' || key === '1D') return minorResponses(key[1] as 'C' | 'D');
  if (key === '1H' || key === '1S') return majorResponses(key[1] as 'H' | 'S');
  if (key === '1N') return ntResponses();
  if (key === '2C') return twoClubResponses();
  if (key === '2H' || key === '2S') return weakTwoResponses(key[1] as 'H' | 'S');
  if (!cfg.multi && key === '2D') return weakTwoDiamondResponses();
  if (!cfg.multi && key === '2D-2N') return WEAK_2D_ASK;
  // Avtaler som avhenger av valgene i budsystemet
  if (!cfg.minorTransfers && (key === '1N-2S')) return null;
  if (!cfg.minorTransfers && key === '1N-2N')
    return [
      r('3N', 'Takker ja: 16–17 hp', { hp: [16, 17] }, (h) => h.hp >= 16),
      r('P', 'Takker nei: 15 hp', { hp: [15, 15] }, () => true),
    ];
  if (!cfg.smolen && (key === '1N-2C-2D-3H' || key === '1N-2C-2D-3S')) return null;
  if (!cfg.smolen && key === '1N-2C-2D') return NT_REBIDS[key].filter((x) => x.call !== '3H' && x.call !== '3S');
  if (NT_REBIDS[key]) return NT_REBIDS[key];
  if (TWO_NT[key]) return TWO_NT[key];
  if (cfg.multi && MULTI[key]) return MULTI[key];
  const parts = key.split('-');
  if (parts.length === 2 && parts[0] === '2C') return twoClubRebid();
  if (parts.length === 3 && parts[0] === '2C') return twoClubResponderRebid(parts[2]);
  if (parts.length === 2) return openerRebid(parts[0], parts[1]);
  return null;
}
