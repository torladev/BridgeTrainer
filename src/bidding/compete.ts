// Avtaler når begge sider melder: innmeldinger, doblinger og svar på dem (docs/BUDSYSTEM.md, del 4–6).
// Reglene har samme form som i system.ts, så robotbud, forklaringer og fasit alltid stemmer overens.
import { type HandInfo, type Strain, type Suit, SUITS_DESC, SUIT_NAME, goodSuit, isMajor } from '../engine/cards';
import { type Call, bidRank, isBid, level, makeBid, strain } from '../engine/auction';
import { type Ctx, type Rule, type Shows, openerRebid, rulesFor, twoClubRebid } from './system';

/** Budrunden sett fra den som skal melde. */
export interface Situation {
  ctx: Ctx;
  /** Motstandernes bud (uten pass), eldste først. `rho` er sant når han sitter rett før deg. */
  theirs: { call: Call; rho: boolean; shows: Shows }[];
  /** Fargene motstanderne har vist. */
  theirSuits: Suit[];
  /** Siste bud uansett side. */
  high: Call;
  highIsTheirs: boolean;
  /** Budet rett før ditt var pass. */
  rhoPassed: boolean;
  /** Passer du nå, er budrunden over. */
  passout: boolean;
  /** Du har allerede passet etter at motstanderne åpnet. */
  passedBefore: boolean;
  /** Åpnet motstanderne budrunden? */
  theyOpened: boolean;
  /** Motstandernes bud siden vår side begynte å melde, er bare doblinger. */
  onlyDoubled: boolean;
  /** Motstanderne har ikke gjort noe etter vårt første bud. */
  quietSince: boolean;
}

const r = (call: Call, meaning: string, shows: Shows, when: Rule['when'], detail?: string): Rule => ({ call, meaning, shows, when, detail });
const nm = (s: Suit) => SUIT_NAME[s];
const between = (h: HandInfo, a: number, b: number) => h.hp >= a && h.hp <= b;
const MAJORS: Suit[] = ['S', 'H'];

/** Stopp i fargen: E, Kx, Dxx eller Knxxx. */
export const stopper = (h: HandInfo, s: Suit) =>
  h.aces.includes(s) || (h.kings.includes(s) && h.len[s] >= 2) || (h.top[s] >= 1 && h.len[s] >= 3) || (h.top5[s] >= 1 && h.len[s] >= 4);

const pass = (meaning = 'Pass', hp: [number, number] = [0, 37], detail?: string) => r('P', meaning, { hp }, () => true, detail);

/** Laveste nivå for fargen over siste bud. */
const lowest = (high: Call, s: Strain) => (bidRank(makeBid(level(high), s)) > bidRank(high) ? level(high) : level(high) + 1);

// ---------- Motstanderne har åpnet, og vår side har ikke meldt ----------
const takeoutShape = (h: HandInfo, theirs: Suit[]) => {
  const unbid = SUITS_DESC.filter((s) => !theirs.includes(s));
  if (theirs.some((s) => h.len[s] > (theirs.length > 1 ? 4 : 3))) return false;
  if (theirs.length === 1 && h.len[theirs[0]] === 3 && h.hp < 13) return false;
  const majors = unbid.filter(isMajor);
  return unbid.every((s) => h.len[s] >= 3) && (majors.length === 0 || majors.some((s) => h.len[s] >= 4) || theirs.length > 1);
};

function overcalls(s: Situation): Rule[] {
  const { high, theirSuits } = s;
  const opening = s.theirs[0].call;
  const lvl = level(high);
  const unbid = SUITS_DESC.filter((x) => !theirSuits.includes(x));
  const balancing = s.passout;
  const light = balancing ? 3 : 0;
  const stops = (h: HandInfo) => theirSuits.every((x) => stopper(h, x));
  const P = pass('Pass: ikke nok til å melde inn', [0, 15], 'Innmelding krever en god femkortsfarge, og dobling krever åpningsstyrke og støtte til de andre fargene.');
  // Har du passet før, melder du bare når motstanderne er i ferd med å få spille en lav kontrakt
  if (s.passedBefore && !(balancing && lvl <= 2)) return [P];

  if (opening === '1N') {
    if (s.theirs.length > 1)
      return [
        ...unbid.filter((x) => lowest(high, x) <= 3).map((x) => r(makeBid(lowest(high, x), x), `Innmelding: 11–16 hp og minst 6 gode ${nm(x)}`, { hp: [11, 16], len: { [x]: 6 } },
          (h) => between(h, 11, 16) && h.len[x] >= 6 && goodSuit(h, x))),
        P,
      ];
    return [
      r('X', `Straffedobling: ${16 - light}+ hp`, { hp: [16 - light, 37], dbl: 'penalty' }, (h) => h.hp >= 16 - light && !s.passedBefore,
        'Du tror motstanderne går bet i 1NT. Makker passer, unntatt med en svak hånd og en lang farge.'),
      ...SUITS_DESC.map((x) => r(`2${x}`, `Innmelding: ${10 - light}–15 hp og minst 5 gode ${nm(x)}`, { hp: [10 - light, 15], len: { [x]: 5 } },
        (h) => between(h, 10 - light, 15) && (h.len[x] >= 6 || (h.len[x] >= 5 && goodSuit(h, x) && !h.balanced)), 'Naturlig. Ikke krav.')),
      P,
    ];
  }
  if (opening === '2C' || opening === '2N' || opening === '3N') {
    const list = unbid.filter((x) => lowest(high, x) <= 3).map((x) =>
      r(makeBid(lowest(high, x), x), `Innmelding: minst 6 gode ${nm(x)}`, { hp: [8, 15], len: { [x]: 6 } }, (h) => between(h, 8, 15) && h.len[x] >= 6 && goodSuit(h, x),
        'Motstanderne er sterke. Du viser fargen for å ta budplass og hjelpe makker med utspillet.'));
    return [...list, P];
  }

  const list: Rule[] = [];
  const oneNT = lowest(high, 'N') === 1;
  if (theirSuits.length && lvl <= 2) {
    const lo = balancing && oneNT ? 11 : 15;
    const hi = balancing && oneNT ? 14 : 18;
    if (!s.passedBefore)
      list.push(r(makeBid(lowest(high, 'N'), 'N'), `Innmelding: ${lo}–${hi} hp, balansert med stopp i ${theirSuits.map(nm).join(' og ')}`, { hp: [lo, hi] },
        (h) => h.balanced && between(h, lo, hi) && stops(h),
        oneNT ? 'Som en 1NT-åpning. Makker kan bruke Stayman og overføringer.' : 'Naturlig, ikke krav.'));
  } else if (lvl === 3)
    list.push(r('3N', '16+ hp med stopp i motstandernes farge', { hp: [16, 21] }, (h) => h.hp >= 16 && stops(h) && h.balanced));

  // Multi 2♦ viser ingen farge: dobling viser bare en god hånd
  const multi = opening === '2D' && !theirSuits.length;
  const X = multi ? 'Dobling: 14+ hp' : `Opplysningsdobling: ${(lvl >= 3 ? 13 : 12) - light}+ hp med støtte til de umeldte fargene`;
  const dbl: Shows = { hp: [multi ? 14 : (lvl >= 3 ? 13 : 12) - light, 37], dbl: 'takeout', forcing: true };
  const xDetail = multi ? 'Motstanderen kan ha hjerter eller spar. Du viser poeng, og makker melder sin beste farge.' : 'Makker skal melde sin beste farge. Med 18+ hp dobler du også med andre hender, og melder videre etterpå.';
  if (lvl <= 4) list.push(r('X', X, dbl, (h) => h.hp >= 18, xDetail));

  const suitRule = (x: Suit, jump = false): Rule | null => {
    const l = lowest(high, x) + (jump ? 1 : 0);
    if (l > 4 || (l === 4 && !isMajor(x))) return null;
    if (jump)
      return l > 3 ? null : r(makeBid(l, x), `Innmelding med hopp: sterk, 14–17 hp og minst 6 gode ${nm(x)}`, { hp: [14, 17], len: { [x]: 6 }, invite: true },
        (h) => between(h, 14, 17) && h.len[x] >= 6 && goodSuit(h, x), 'Svake sperremeldinger er ikke med i systemet ditt, så hoppet viser en god hånd.');
    const [lo, hi, len] = l === 1 ? [8, 17, 5] : l === 2 ? [11, 17, 5] : l === 3 ? [12, 17, 6] : [13, 17, 7];
    const min = Math.max(7, lo - light);
    return r(makeBid(l, x), `Innmelding: ${min}–${hi} hp og minst ${len}${l > 1 && len === 5 ? ' gode' : ''} ${nm(x)}`, { hp: [min, hi], len: { [x]: len } },
      (h) => between(h, min, hi) && h.len[x] >= len && (l === 1 ? h.hp >= 10 || h.top5[x] >= 2 || balancing : h.len[x] > len || goodSuit(h, x)),
      l === 1 ? 'Naturlig. Ikke krav.' : 'Du må ta flere stikk på dette nivået, så fargen skal være god.');
  };
  const push = (x: Rule | null) => x && list.push(x);
  const longFirst = unbid; // spar, hjerter, ruter, kløver
  if (!balancing) longFirst.forEach((x) => push(suitRule(x, true)));
  longFirst.filter(isMajor).forEach((x) => {
    const rule = suitRule(x);
    push(rule && { ...rule, when: (h, c) => rule.when(h, c) && (x === 'S' || h.len.H > h.len.S || !unbid.includes('S')) });
  });
  if (x4(lvl, high) && !multi) list.push(r('X', X, dbl, (h) => h.hp >= (lvl >= 3 ? 13 : 12) - light && takeoutShape(h, theirSuits), xDetail));
  if (multi) list.push(r('X', X, dbl, (h) => h.hp >= 14, xDetail));
  longFirst.filter((x) => !isMajor(x)).forEach((x) => push(suitRule(x)));
  return [...list, P];
}
/** Opplysningsdobling brukes til og med 4♥. */
const x4 = (lvl: number, high: Call) => lvl <= 3 || high === '4H' || high === '4D' || high === '4C';

// ---------- Makker har doblet for opplysning ----------
function advanceDouble(s: Situation): Rule[] {
  const { high, theirSuits } = s;
  const unbid = SUITS_DESC.filter((x) => !theirSuits.includes(x) && x !== (strain(high) as Suit));
  const free = !s.rhoPassed && isBid(high) && s.theirs[s.theirs.length - 1].call !== 'XX';
  const stops = (h: HandInfo) => theirSuits.every((x) => stopper(h, x));
  const best = (h: HandInfo, set: Suit[]) => set.reduce<Suit | null>((b, x) => (b === null || h.len[x] > h.len[b] ? x : b), null);
  const majors = unbid.filter(isMajor);
  const minors = unbid.filter((x) => !isMajor(x));
  const list: Rule[] = [];
  const trumpSuit = strain(high) === 'N' ? null : (strain(high) as Suit);
  if (!free && trumpSuit && s.rhoPassed)
    list.push(r('P', `Straffepass: minst 5 gode ${nm(trumpSuit)}`, { hp: [6, 37], len: { [trumpSuit]: 5 } }, (h) => h.len[trumpSuit] >= 5 && goodSuit(h, trumpSuit) && h.hp >= 6,
      'Du gjør doblingen om til straff fordi du har mange stikk i fargen deres.'));
  for (const x of majors) {
    const l = lowest(high, x);
    const mine = (h: HandInfo) => h.len[x] >= 4 && best(h, majors) === x;
    const game = l >= 3 ? 9 : 12;
    if (l > 4) continue;
    if (l <= 4) list.push(r(`4${x}`, l === 4 ? `Naturlig: minst 4 ${nm(x)}` : `Utgang: ${game}+ hp og minst 4 ${nm(x)}`, { hp: [l === 4 ? 0 : game, 15], len: { [x]: 4 }, trump: x },
      (h) => mine(h) && (l === 4 ? !free || h.hp >= 8 : h.hp >= game)));
    if (l + 1 < 4) list.push(r(makeBid(l + 1, x), `Invitt: 9–11 hp og minst 4 ${nm(x)}`, { hp: [9, 11], len: { [x]: 4 }, invite: true }, (h) => mine(h) && h.hp >= 9, 'Hopp viser gode poeng. Makker melder utgang med mer enn minimum.'));
    if (l < 4) list.push(r(makeBid(l, x), free ? `6–8 hp og minst 4 ${nm(x)}` : `0–8 hp, viser ${nm(x)}`, { hp: [free ? 6 : 0, 8], len: { [x]: 4 } }, (h) => mine(h) && (!free || h.hp >= 6),
      free ? 'Du melder frivillig etter motstandernes bud, så du har litt.' : 'Makker har bedt deg melde. Du kan ha helt ned til 0 hp.'));
  }
  if (theirSuits.length) {
    const nt = lowest(high, 'N');
    list.push(r('3N', '13+ hp med stopp i motstandernes farge', { hp: [nt === 3 ? 9 : 13, 17] }, (h) => h.hp >= (nt === 3 ? 10 : 13) && stops(h)));
    if (nt <= 2) list.push(r('2N', nt === 2 ? '8–12 hp med stopp, invitt' : '11–12 hp med stopp, invitt', { hp: [nt === 2 ? 8 : 11, 12], invite: true }, (h) => between(h, nt === 2 ? 9 : 11, 12) && stops(h)));
    if (nt === 1) list.push(r('1N', '6–10 hp med stopp i motstandernes farge', { hp: [6, 10] }, (h) => between(h, 6, 10) && stops(h) && !minors.some((x) => h.len[x] >= 6)));
  }
  for (const x of minors) {
    const l = lowest(high, x);
    const mine = (h: HandInfo) => h.len[x] >= 4 && best(h, minors) === x;
    if (l > 4) continue;
    if (l + 1 <= 4 && l <= 2) list.push(r(makeBid(l + 1, x), `Invitt: 9+ hp og minst 4 ${nm(x)}`, { hp: [9, 13], len: { [x]: 4 }, invite: true }, (h) => mine(h) && h.hp >= 9 && (h.len[x] >= 5 || !free)));
    list.push(r(makeBid(l, x), free ? `6–9 hp og minst 5 ${nm(x)}` : `0–8 hp, viser ${nm(x)}`, { hp: [free ? 6 : 0, 9], len: { [x]: free ? 5 : 4 }, trump: x },
      (h) => mine(h) && (!free || (h.hp >= 6 && h.len[x] >= 5)), free ? undefined : 'Makker har bedt deg melde. Du kan ha helt ned til 0 hp.'));
  }
  if (free && level(high) >= 3 && trumpSuit)
    list.push(r('X', 'Dobling: 10+ hp, helst straff', { hp: [10, 37], dbl: 'penalty' }, (h) => h.hp >= 10, 'Makker har også en god hånd, så motstanderne har meldt for høyt.'));
  if (free && level(high) <= 2)
    list.push(r('X', 'Dobling: 10+ hp uten en klar farge', { hp: [10, 37], dbl: 'takeout', forcing: true }, (h) => h.hp >= 10, 'Du viser poeng. Makker melder det som beskriver hånden best.'));
  if (free) return [...list, pass('Pass: 0–5 hp, eller ingen farge å vise', [0, 8], 'Motstanderen meldte over doblingen, så du må ikke melde lenger.')];
  // Ingen firekortsfarge utenom motstandernes: billigste farge med tre kort
  const cheap = [...unbid].sort((a, b) => bidRank(makeBid(lowest(high, a), a)) - bidRank(makeBid(lowest(high, b), b)));
  for (const x of cheap) list.push(r(makeBid(lowest(high, x), x), `0–8 hp, viser ${nm(x)}`, { hp: [0, 8], len: { [x]: 3 } }, (h) => h.len[x] >= 3));
  return [...list, pass()];
}

// ---------- Makker har meldt inn en farge ----------
function advanceOvercall(s: Situation): Rule[] {
  const { high, theirSuits, ctx } = s;
  const pc = ctx.partnerLastCall!;
  const x = strain(pc) as Suit;
  const strong = !!ctx.partnerLast?.invite;
  const l = lowest(high, x);
  const unbid = SUITS_DESC.filter((y) => y !== x && !theirSuits.includes(y));
  const stops = (h: HandInfo) => theirSuits.every((y) => stopper(h, y));
  const list: Rule[] = [];
  const long = (ctx.partnerLast?.len?.[x] ?? 5) >= 6; // makker har vist seks kort: to er nok til tilpass
  if (strong) {
    // Innmelding med hopp: 14–17 hp og sekskortsfarge
    if (isMajor(x)) list.push(r(`4${x}`, `Utgang: 8+ hp og minst 2 ${nm(x)}`, { hp: [8, 20], trump: x }, (h) => h.hp >= 8 && h.len[x] >= 2));
    list.push(r('3N', '10+ hp med stopp i motstandernes farge', { hp: [10, 20] }, (h) => h.hp >= 10 && stops(h)));
    if (!isMajor(x)) list.push(r(`5${x}`, `Utgang: 12+ hp og minst 3 ${nm(x)}`, { hp: [12, 20], trump: x }, (h) => h.hp >= 12 && h.len[x] >= 3));
    return [...list, pass('Pass: for svak til utgang', [0, 9])];
  }
  if (isMajor(x) && l <= 4) {
    list.push(r(`4${x}`, `Utgang: 13+ hp og 3 ${nm(x)}, eller 5 ${nm(x)} og en svakere hånd`, { hp: [6, 17], len: { [x]: 3 }, trump: x },
      (h) => (h.len[x] >= 3 && h.hp >= 13) || (h.len[x] >= 4 && h.hp >= 11) || (h.len[x] >= 5 && between(h, 5, 10)), 'Med fem trumf melder du utgang også som sperre.'));
  }
  if (isMajor(x) && long && l <= 4) list.push(r(`4${x}`, `Utgang: 11+ hp og minst 2 ${nm(x)}`, { hp: [11, 17], len: { [x]: 2 }, trump: x }, (h) => h.len[x] >= 2 && h.hp >= 11));
  if (l === 2) list.push(r(`3${x}`, `Invitt: 10–12 hp og minst 3 ${nm(x)}`, { hp: [10, 12], len: { [x]: 3 }, invite: true, trump: x }, (h) => h.len[x] >= 3 && between(h, 10, 12), 'Makker melder utgang med en god innmelding.'));
  if (l <= 3) list.push(r(makeBid(l, x), `Støtte: ${l === 3 ? '7–12' : '6–9'} hp og minst 3 ${nm(x)}`, { hp: [l === 3 ? 7 : 6, l === 3 ? 12 : 9], len: { [x]: 3 }, trump: x },
    (h) => h.len[x] >= 3 && between(h, l === 3 ? 7 : 6, l === 3 ? 12 : 9), 'Makker har minst fem kort, så dere har tilpass. Ikke krav.'));
  for (const y of unbid) {
    const ly = lowest(high, y);
    if (ly > 3) continue;
    const need = ly === 1 ? 8 : ly === 2 ? 10 : 12;
    list.push(r(makeBid(ly, y), `Ny farge: ${need}+ hp og minst ${ly === 3 ? 6 : 5} ${nm(y)}`, { hp: [need, 15], len: { [y]: ly === 3 ? 6 : 5 } },
      (h) => h.hp >= need && h.len[y] >= (ly === 3 ? 6 : 5) && h.len[x] < 3, 'Naturlig. Ikke krav, men makker melder gjerne videre med en god hånd.'));
  }
  if (theirSuits.length) {
    const nt = lowest(high, 'N');
    list.push(r('3N', '14+ hp med stopp i motstandernes farge', { hp: [14, 20] }, (h) => h.hp >= 14 && stops(h)));
    if (nt <= 2) list.push(r('2N', `Invitt: ${nt === 2 ? '10–13' : '12–13'} hp med stopp`, { hp: [nt === 2 ? 10 : 12, 13], invite: true }, (h) => between(h, nt === 2 ? 10 : 12, 13) && stops(h)));
    if (nt === 1) list.push(r('1N', '8–11 hp med stopp i motstandernes farge', { hp: [8, 11] }, (h) => between(h, 8, 11) && stops(h)));
  }
  return [...list, pass('Pass: ingen støtte og ikke nok til å melde', [0, 12], 'Innmeldingen er ikke krav.')];
}

// ---------- Makker åpnet, og motstanderen til høyre meldte ----------
function respondAfterDouble(M: Suit): Rule[] {
  const major = isMajor(M);
  const n = nm(M);
  const need = M === 'C' ? 5 : 4;
  const list: Rule[] = [];
  if (major)
    list.push(
      r(`4${M}`, `Sperre: 0–9 hp og minst 5 ${n}`, { hp: [0, 9], len: { [M]: 5 }, trump: M }, (h) => h.len[M] >= 5 && h.hp <= 9),
      r(`3${M}`, `Invitt: 10–12 hp og minst 4 ${n}`, { hp: [10, 12], len: { [M]: 4 }, invite: true, trump: M }, (h) => h.len[M] >= 4 && between(h, 10, 12), 'Truscott brukes ikke, så hoppet viser poeng.'),
      r(`2${M}`, `5–9 hp og minst 3 ${n}`, { hp: [5, 9], len: { [M]: 3 }, trump: M }, (h) => h.len[M] >= 3 && between(h, 5, 9)),
    );
  list.push(r('XX', 'Redobling: 10+ hp', { hp: [10, 37], forcing: false }, (h) => h.hp >= 10, 'Dere har mest poeng. Makker passer som regel og lar deg vise hånden din etterpå.'));
  for (const y of (['H', 'S', 'D', 'C'] as Suit[]).filter((y) => y !== M)) {
    const l = lowest(`1${M}`, y);
    if (l === 1) list.push(r(`1${y}`, `6–9 hp og minst 4 ${nm(y)}`, { hp: [6, 9], len: { [y]: 4 } }, (h) => between(h, 6, 9) && h.len[y] >= 4));
  }
  for (const y of (['S', 'H', 'D', 'C'] as Suit[]).filter((y) => y !== M && lowest(`1${M}`, y) === 2))
    list.push(r(`2${y}`, `5–9 hp og minst 6 ${nm(y)}`, { hp: [5, 9], len: { [y]: 6 } }, (h) => between(h, 5, 9) && h.len[y] >= 6, 'Naturlig, ikke krav. Med 10+ hp redobler du først.'));
  if (!major) list.push(r(`2${M}`, `5–9 hp og minst ${need} ${n}`, { hp: [5, 9], len: { [M]: need }, trump: M }, (h) => between(h, 5, 9) && h.len[M] >= need));
  list.push(r('1N', '7–9 hp, balansert', { hp: [7, 9] }, (h) => between(h, 7, 9)));
  return [...list, pass('Pass: 0–6 hp', [0, 6])];
}

function respondAfterOvercall(s: Situation): Rule[] {
  const { high, theirSuits, ctx } = s;
  const M = strain(ctx.partnerLastCall!) as Suit;
  const n = nm(M);
  const their = theirSuits[theirSuits.length - 1] ?? (strain(high) as Suit);
  const L = level(high);
  const l = lowest(high, M);
  const nt = lowest(high, 'N');
  const unbid = SUITS_DESC.filter((y) => y !== M && y !== their);
  const major = isMajor(M);
  const list: Rule[] = [];
  if (major && l <= 4)
    list.push(r(`4${M}`, `Utgang: 13+ hp og minst 3 ${n}, eller 5 ${n} og en svakere hånd`, { hp: [6, 17], len: { [M]: 3 }, trump: M },
      (h) => (h.len[M] >= 3 && h.hp >= 13) || (h.len[M] >= 4 && h.hp >= 12) || (h.len[M] >= 5 && between(h, 4, 11)), 'Med fem trumf melder du utgang også som sperre.'));
  if (major && l === 2) list.push(r(`3${M}`, `Invitt: 10–12 hp og minst 3 ${n}`, { hp: [10, 12], len: { [M]: 3 }, invite: true, trump: M }, (h) => h.len[M] >= 3 && between(h, 10, 12)));
  if (major && l <= 3) list.push(r(makeBid(l, M), `Støtte: ${l === 3 ? '8–12' : '6–9'} hp og minst 3 ${n}`, { hp: [l === 3 ? 8 : 6, l === 3 ? 12 : 9], len: { [M]: 3 }, trump: M },
    (h) => h.len[M] >= 3 && between(h, l === 3 ? 8 : 6, l === 3 ? 12 : 9)));
  // Ny farge: fire kort på 1-trinnet, fem kort på 2- og 3-trinnet
  for (const y of (['H', 'S', 'D', 'C'] as Suit[]).filter((y) => unbid.includes(y) && lowest(high, y) === 1 && (isMajor(y))))
    list.push(r(`1${y}`, `6+ hp og minst 4 ${nm(y)}`, { hp: [6, 37], len: { [y]: 4 }, forcing: true }, (h) => h.hp >= 6 && h.len[y] >= 4 && (y === 'S' || h.len.H >= h.len.S || !unbid.includes('S')), 'Krav én runde.'));
  const newSuit = (y: Suit) => {
    const ly = lowest(high, y);
    if (ly !== 2 && ly !== 3) return;
    const need = ly === 2 ? 10 : 12;
    list.push(r(makeBid(ly, y), `${need}+ hp og minst 5 ${nm(y)}`, { hp: [need, 37], len: { [y]: 5 }, forcing: true }, (h) => h.hp >= need && h.len[y] >= 5, 'Naturlig og krav.'));
  };
  unbid.filter(isMajor).forEach(newSuit);
  // Negativ dobling
  const openMajors = unbid.filter((y) => isMajor(y) && lowest(high, y) > 1); // major som ikke kan meldes på 1-trinnet
  const xMin = L === 1 ? 7 : L === 2 ? 8 : 10;
  if (L <= 3) {
    const only = openMajors.length === 1 ? openMajors[0] : null;
    const meaning = only
      ? `Negativ dobling: ${xMin}+ hp og 4 ${nm(only)}`
      : openMajors.length === 2
        ? `Negativ dobling: ${xMin}+ hp og minst én 4-korts major`
        : `Negativ dobling: ${xMin}+ hp og de umeldte fargene`;
    const detail = openMajors.length
      ? 'Ikke straff. Makker melder majoren med 4 kort, og ellers det som beskriver hånden best. Med 12+ hp og ikke noe annet bud dobler du også.'
      : 'Ikke straff. Benekter en 4-korts major som du kunne meldt på 1-trinnet.';
    const shows: Shows = { hp: [xMin, 37], dbl: 'negative', forcing: true, len: only ? { [only]: 4 } : undefined };
    if (openMajors.length) list.push(r('X', meaning, shows, (h) => h.hp >= xMin && openMajors.some((y) => h.len[y] >= 4), detail));
    // Grand med stopp
    list.push(r('3N', '13–16 hp med stopp i motstandernes farge', { hp: [13, 16] }, (h) => between(h, 13, 18) && stopper(h, their) && h.balanced));
    if (nt <= 2) list.push(r('2N', `Invitt: ${nt === 2 ? '10–12' : '11–12'} hp med stopp`, { hp: [nt === 2 ? 10 : 11, 12], invite: true }, (h) => between(h, nt === 2 ? 10 : 11, 12) && stopper(h, their) && h.balanced));
    if (nt === 1) list.push(r('1N', `7–10 hp med stopp i ${nm(their)}`, { hp: [7, 10] }, (h) => between(h, 7, 10) && stopper(h, their) && (h.balanced || h.len[M] < 4)));
    unbid.filter((y) => !isMajor(y)).forEach(newSuit);
    if (!major) {
      const need = M === 'C' ? 5 : 4;
      if (l <= 2) list.push(r(`3${M}`, `Invitt: 10–12 hp og minst ${need} ${n}`, { hp: [10, 12], len: { [M]: need }, invite: true, trump: M }, (h) => between(h, 10, 12) && h.len[M] >= need));
      if (l <= 3) list.push(r(makeBid(l, M), `Støtte: ${l === 3 ? '8–12' : '6–9'} hp og minst ${need} ${n}`, { hp: [l === 3 ? 8 : 6, l === 3 ? 12 : 9], len: { [M]: need }, trump: M }, (h) => between(h, l === 3 ? 8 : 6, l === 3 ? 12 : 9) && h.len[M] >= need));
    }
    if (!openMajors.length) list.push(r('X', meaning, shows, (h) => h.hp >= xMin + 1 && unbid.filter((y) => !isMajor(y)).some((y) => h.len[y] >= 4) && h.len[their] <= 3, detail));
    list.push(r('X', meaning, shows, (h) => h.hp >= 12, detail));
  } else
    list.push(r('X', 'Dobling: 10+ hp, helst straff', { hp: [10, 37], dbl: 'penalty' }, (h) => h.hp >= 10, 'På dette nivået passer makker med en vanlig hånd.'));
  return [...list, pass('Pass: for svak, eller ingen passende bud', [0, 11], 'Makker får en ny sjanse hvis motstanderne passer.')];
}

function respondAfterNT(M: Suit): Rule[] {
  const n = nm(M);
  return [
    r('X', 'Straffedobling: 10+ hp', { hp: [10, 37], dbl: 'penalty' }, (h) => h.hp >= 10, 'Dere har mest poeng, og 1NT går trolig bet.'),
    r(`2${M}`, `5–9 hp og minst ${isMajor(M) ? 3 : 5} ${n}`, { hp: [5, 9], len: { [M]: isMajor(M) ? 3 : 5 }, trump: M }, (h) => between(h, 5, 9) && h.len[M] >= (isMajor(M) ? 3 : 5)),
    ...SUITS_DESC.filter((y) => y !== M).map((y) => r(`2${y}`, `5–9 hp og minst 6 ${nm(y)}`, { hp: [5, 9], len: { [y]: 6 } }, (h) => between(h, 5, 9) && h.len[y] >= 6, 'Naturlig, ikke krav.')),
    pass('Pass', [0, 9]),
  ];
}

/** Makker åpnet 1NT, og motstanderen meldte: helt naturlig. */
function ntInterference(s: Situation): Rule[] {
  const { high, theirSuits } = s;
  const last = s.theirs[s.theirs.length - 1].call;
  if (last === 'X')
    return [
      ...SUITS_DESC.map((y) => r(`2${y}`, `Naturlig: 0–7 hp og minst 5 ${nm(y)}`, { hp: [0, 7], len: { [y]: 5 } }, (h) => h.hp <= 7 && h.len[y] >= 5, 'Du flykter til fargen din. Stayman og overføringer gjelder ikke etter doblingen.')),
      r('XX', 'Redobling: 8+ hp', { hp: [8, 37] }, (h) => h.hp >= 8, 'Dere har mest poeng, og 1NT bør stå.'),
      pass('Pass: 0–7 hp, ingen lang farge', [0, 7]),
    ];
  const stops = (h: HandInfo) => theirSuits.every((x) => stopper(h, x));
  const unbid = SUITS_DESC.filter((y) => !theirSuits.includes(y));
  const list: Rule[] = [];
  for (const y of unbid.filter(isMajor)) if (lowest(high, y) <= 4) list.push(r(`4${y}`, `Utgang: 9+ hp og minst 6 ${nm(y)}`, { hp: [9, 15], len: { [y]: 6 }, trump: y }, (h) => h.hp >= 9 && h.len[y] >= 6));
  const nt = lowest(high, 'N');
  for (const y of unbid) {
    const l = lowest(high, y);
    if (l === 3) list.push(r(`3${y}`, `Naturlig: 10+ hp og minst 5 ${nm(y)}, krav`, { hp: [10, 37], len: { [y]: 5 }, forcing: true }, (h) => h.hp >= 10 && h.len[y] >= 5 && isMajor(y)));
    if (l === 2) {
      list.push(r(`3${y}`, `Naturlig: 10+ hp og minst 5 ${nm(y)}, krav`, { hp: [10, 37], len: { [y]: 5 }, forcing: true }, (h) => h.hp >= 10 && h.len[y] >= 5 && isMajor(y)));
      list.push(r(`2${y}`, `Naturlig: 4–9 hp og minst 5 ${nm(y)}`, { hp: [4, 9], len: { [y]: 5 } }, (h) => between(h, 4, 9) && h.len[y] >= 5, 'Overføringer gjelder ikke etter innmeldingen. Ikke krav.'));
    }
  }
  const t = theirSuits[theirSuits.length - 1];
  if (t) list.push(r('X', `Straffedobling: 8+ hp og minst 4 ${nm(t)}`, { hp: [8, 37], dbl: 'penalty' }, (h) => h.hp >= 8 && h.len[t] >= 4 && h.top5[t] >= 2));
  list.push(r('3N', '10+ hp med stopp i motstandernes farge', { hp: [10, 16] }, (h) => h.hp >= 10 && stops(h)));
  if (nt <= 2) list.push(r('2N', 'Invitt: 8–9 hp med stopp', { hp: [8, 9], invite: true }, (h) => between(h, 8, 9) && stops(h)));
  if (t) list.push(r('X', `Straffedobling: 8+ hp og minst 4 ${nm(t)}`, { hp: [8, 37], dbl: 'penalty' }, (h) => h.hp >= 10));
  return [...list, pass('Pass: 0–7 hp', [0, 9])];
}

// ---------- Åpnerens andre bud ----------
/** Makker doblet negativt. */
function afterNegativeDouble(s: Situation): Rule[] {
  const { high, theirSuits, ctx } = s;
  const O = strain(ctx.myLastCall!) as Suit;
  const free = !s.rhoPassed;
  const unbid = SUITS_DESC.filter((y) => y !== O && !theirSuits.includes(y));
  const stops = (h: HandInfo) => theirSuits.every((x) => stopper(h, x));
  const list: Rule[] = [];
  for (const y of unbid.filter(isMajor)) {
    const l = lowest(high, y);
    if (l > 4) continue;
    list.push(r(`4${y}`, l === 4 ? `Minst 4 ${nm(y)}` : `Utgang: 18+ poeng og 4 ${nm(y)}`, { hp: [l === 4 ? 14 : 17, 21], len: { [y]: 4 }, trump: y }, (h) => h.len[y] >= 4 && h.hp + h.lp >= (l === 4 ? 15 : 18)));
    if (l + 1 < 4) list.push(r(makeBid(l + 1, y), `Invitt: 15–17 hp og 4 ${nm(y)}`, { hp: [15, 17], len: { [y]: 4 }, invite: true, trump: y }, (h) => h.len[y] >= 4 && h.hp + h.lp >= 15));
    if (l < 4) list.push(r(makeBid(l, y), `${l + 1 < 4 ? '11–14' : '11–17'} hp og 4 ${nm(y)}`, { hp: [11, l + 1 < 4 ? 14 : 17], len: { [y]: 4 }, trump: y }, (h) => h.len[y] >= 4));
  }
  const nt = lowest(high, 'N');
  list.push(r('3N', '18+ hp med stopp i motstandernes farge', { hp: [nt === 3 ? 15 : 18, 21] }, (h) => h.hp >= (nt === 3 ? 15 : 18) && stops(h)));
  if (nt === 1) {
    list.push(r('2N', '18–19 hp med stopp', { hp: [18, 19], invite: true }, () => false));
    list.push(r('1N', '11–14 hp med stopp i motstandernes farge', { hp: [11, 14] }, (h) => h.balanced && stops(h)));
  }
  const lo = lowest(high, O);
  if (lo <= 2) list.push(r(`3${O}`, `15–17 hp og minst 6 ${nm(O)}`, { hp: [15, 17], len: { [O]: 6 }, invite: true }, (h) => h.len[O] >= 6 && h.hp >= 15));
  if (lo <= 3) list.push(r(makeBid(lo, O), `11–14 hp og minst 6 ${nm(O)}`, { hp: [11, lo === 3 ? 17 : 14], len: { [O]: 5 } }, (h) => h.len[O] >= 6));
  if (nt === 2) list.push(r('2N', '12–14 hp med stopp i motstandernes farge', { hp: [11, 15] }, (h) => h.balanced && stops(h)));
  for (const y of unbid.filter((y) => !isMajor(y))) {
    const l = lowest(high, y);
    if (l <= 3) list.push(r(makeBid(l, y), `Minst 4 ${nm(y)}`, { hp: [11, 17], len: { [y]: 4 } }, (h) => h.len[y] >= 4));
  }
  if (free) return [...list.filter((x) => x.call !== makeBid(lo, O) || lo <= 2), pass('Pass: minimum uten noe nytt å vise', [11, 14])];
  if (lo <= 3) list.push(r(makeBid(lo, O), `11–14 hp, viser ${nm(O)} igjen`, { hp: [11, 14], len: { [O]: 5 } }, (h) => h.len[O] >= 5));
  for (const y of unbid.filter(isMajor)) if (lowest(high, y) <= 2) list.push(r(makeBid(lowest(high, y), y), '', { hp: [11, 14] }, (h) => h.len[y] >= 3));
  if (lo <= 4) list.push(r(makeBid(lo, O), `Viser ${nm(O)} igjen`, { hp: [11, 14] }, () => true));
  return [...list, pass()];
}

/** Makker svarte, og motstanderen til høyre meldte: støtte, supportdobling, lang farge eller pass. */
function openerAfterInterference(s: Situation): Rule[] {
  const { high, theirSuits, ctx } = s;
  const O = strain(ctx.myLastCall!) as Suit;
  const resp = ctx.partnerLastCall!;
  const list: Rule[] = [];
  const stops = (h: HandInfo) => theirSuits.every((x) => stopper(h, x));
  const y = isBid(resp) && strain(resp) !== 'N' ? (strain(resp) as Suit) : null;
  if (y && y !== O) {
    const l = lowest(high, y);
    if (isMajor(y) && l <= 4) list.push(r(`4${y}`, `Utgang: 18+ poeng og 4 ${nm(y)}`, { hp: [17, 21], len: { [y]: 4 }, trump: y }, (h) => h.len[y] >= 4 && h.hp + h.lp >= 18));
    if (l === 2) list.push(r(`3${y}`, `Invitt: 15–17 hp og 4 ${nm(y)}`, { hp: [15, 17], len: { [y]: 4 }, invite: true, trump: y }, (h) => h.len[y] >= 4 && h.hp + h.lp >= 15));
    if (l <= 3) list.push(r(makeBid(l, y), `${l === 2 ? '11–14' : '13–17'} hp og 4 ${nm(y)}`, { hp: [l === 2 ? 11 : 13, l === 2 ? 14 : 17], len: { [y]: 4 }, trump: y }, (h) => h.len[y] >= 4 && (l <= 2 || h.hp + h.lp >= 14)));
    if (isMajor(y) && level(resp) === 1 && bidRank(high) < bidRank(`2${y}`) && s.theirs[s.theirs.length - 1].call !== 'X')
      list.push(r('X', `Supportdobling: 3 ${nm(y)} og en god åpning`, { hp: [12, 21], len: { [y]: 3 }, dbl: 'support', forcing: true }, (h) => h.len[y] === 3 && h.hp >= 12,
        `Ikke straff. Med 4 ${nm(y)} støtter du direkte.`));
  }
  if (y === O) {
    // Makker har støttet fargen din
    const l = lowest(high, O);
    if (isMajor(O) && l <= 4) list.push(r(`4${O}`, 'Utgang: 18+ poeng', { hp: [17, 21], trump: O }, (h) => h.hp + h.lp >= 18));
    if (l <= 3) list.push(r(makeBid(l, O), `Kjemper om kontrakten med minst 6 ${nm(O)}, eller 15+ hp`, { hp: [12, 17], len: { [O]: 6 }, trump: O }, (h) => h.len[O] >= 6 || h.hp + h.lp >= 16));
  }
  const nt = lowest(high, 'N');
  if (nt <= 3 && theirSuits.length) list.push(r(makeBid(nt, 'N'), `${nt === 1 ? '15–18' : '18–19'} hp med stopp i motstandernes farge`, { hp: [18, 19], invite: nt < 3 }, (h) => between(h, 18, 19) && stops(h)));
  if (y !== O) {
    const lo = lowest(high, O);
    if (lo <= 3) list.push(r(makeBid(lo, O), `${lo === 2 ? '12–16' : '15–18'} hp og minst 6 ${nm(O)}`, { hp: [lo === 2 ? 12 : 15, lo === 2 ? 16 : 18], len: { [O]: 6 } }, (h) => h.len[O] >= 6 && h.hp >= (lo === 2 ? 12 : 15)));
    for (const z of SUITS_DESC.filter((z) => z !== O && z !== y && !theirSuits.includes(z))) {
      const l = lowest(high, z);
      const below = bidRank(makeBid(2, z)) < bidRank(makeBid(2, O));
      const need = l === 2 && below ? 13 : 16;
      if (l <= 3) list.push(r(makeBid(l, z), `${need}+ hp og minst 4 ${nm(z)}`, { hp: [need, 21], len: { [z]: 4 } }, (h) => h.len[z] >= 4 && h.hp >= need && !h.balanced));
    }
  }
  return [...list, pass('Pass: minimum uten noe nytt å vise', [11, 17], 'Makker får melde igjen, så du trenger ikke melde med en vanlig åpning.')];
}

/** Makker har passet, og motstanderne har meldt. */
function openerReopens(s: Situation): Rule[] {
  const { high, theirSuits, ctx } = s;
  const O = strain(ctx.myLastCall!) as Suit;
  const L = level(high);
  const live = !s.passout; // rho meldte: budrunden dør ikke om du passer
  const list: Rule[] = [];
  const lo = lowest(high, O);
  if (strain(high) !== 'N' && L <= 3) {
    const need = live ? (L === 3 ? 18 : 16) : L === 3 ? 15 : 12;
    list.push(r('X', `Opplysningsdobling: ${need}+ hp, kort i motstandernes farge`, { hp: [need, 21], dbl: 'takeout', forcing: true },
      (h) => h.hp >= need && theirSuits.every((x) => h.len[x] <= 2) && SUITS_DESC.filter((x) => x !== O && !theirSuits.includes(x)).every((x) => h.len[x] >= 3),
      'Makker melder sin beste farge. Har makker passet med mange kort i fargen deres, kan han passe igjen til straff.'));
  }
  if (lo <= 3) list.push(r(makeBid(lo, O), `${lo === 2 ? '13+' : '16+'} hp og minst 6 ${nm(O)}`, { hp: [lo === 2 ? 13 : 16, 21], len: { [O]: 6 } }, (h) => h.len[O] >= 6 && h.hp >= (lo === 2 ? 13 : 16)));
  for (const z of SUITS_DESC.filter((z) => z !== O && !theirSuits.includes(z))) {
    const l = lowest(high, z);
    const below = bidRank(makeBid(2, z)) < bidRank(makeBid(2, O));
    const need = l === 2 && below ? (live ? 15 : 13) : 17;
    if (l <= 3) list.push(r(makeBid(l, z), `${need}+ hp og minst ${l === 3 ? 5 : 4} ${nm(z)}`, { hp: [need, 21], len: { [z]: l === 3 ? 5 : 4 } }, (h) => h.len[z] >= (l === 3 ? 5 : 4) && h.hp >= need && !h.balanced));
  }
  const nt = lowest(high, 'N');
  if (nt <= 2 && theirSuits.length) list.push(r(makeBid(nt, 'N'), '18–19 hp med stopp i motstandernes farge', { hp: [18, 19], invite: true }, (h) => between(h, 18, 19) && h.balanced && theirSuits.every((x) => stopper(h, x))));
  return [...list, pass('Pass: makker har ikke vist noe, og du har en vanlig åpning', [11, 17])];
}

/** Du doblet for opplysning, og makker har svart med en farge. */
function doublerRebid(s: Situation): Rule[] {
  const { high, theirSuits, ctx } = s;
  const y = strain(ctx.partnerLastCall!) as Suit;
  const jumped = !!ctx.partnerLast?.invite;
  const l = lowest(high, y);
  const list: Rule[] = [];
  const need = jumped ? 14 : 20;
  if (isMajor(y) && l <= 4) list.push(r(`4${y}`, `Utgang: ${need}+ poeng og støtte`, { hp: [need - 1, 37], len: { [y]: 3 }, trump: y }, (h) => h.len[y] >= 3 && h.hp + (h.len[y] >= 4 ? h.lp : 0) >= need));
  if (!isMajor(y) && jumped) list.push(r('3N', '15+ hp med stopp i motstandernes farge', { hp: [15, 37] }, (h) => h.hp >= 15 && theirSuits.every((x) => stopper(h, x))));
  if (!jumped && l <= 3) list.push(r(makeBid(l, y), `Invitt: ${s.rhoPassed ? 16 : 14}–19 hp og 4 ${nm(y)}`, { hp: [s.rhoPassed ? 16 : 14, 19], len: { [y]: 4 }, invite: true, trump: y }, (h) => h.len[y] >= 4 && h.hp >= (s.rhoPassed ? 16 : 14), 'Makker kan ha 0 hp, så du må ha mye ekstra.'));
  const nt = lowest(high, 'N');
  if (nt <= 2 && !jumped) list.push(r(makeBid(nt, 'N'), '19–21 hp, balansert med stopp', { hp: [19, 21], invite: true }, (h) => h.hp >= 19 && h.balanced && theirSuits.every((x) => stopper(h, x))));
  for (const z of SUITS_DESC.filter((z) => z !== y && !theirSuits.includes(z))) {
    const lz = lowest(high, z);
    if (lz <= 3 || (lz === 4 && isMajor(z))) list.push(r(makeBid(lz, z), `Sterk: 18+ hp og minst 5 ${nm(z)}`, { hp: [18, 37], len: { [z]: 5 }, invite: true }, (h) => h.hp >= 18 && h.len[z] >= 5));
  }
  return [...list, pass(jumped ? 'Pass: minimum' : 'Pass: vanlig dobling', [12, 18], jumped ? undefined : 'Makker ble bedt om å melde og har ikke lovet poeng.')];
}

/** Avtaler i konkurranse. Null når det ikke finnes noen fast avtale; da brukes skjønn. */
export function competeRules(s: Situation): Rule[] | null {
  const rules = situationRules(s);
  if (!rules) return null;
  // Et bud har bare én betydning. Nødløsninger (f.eks. tre kort når ingenting annet passer) forklares likt.
  const first = new Map<Call, Rule>();
  for (const x of rules) if (!first.has(x.call)) first.set(x.call, x);
  return rules.map((x) => {
    const f = first.get(x.call)!;
    return { ...x, meaning: f.meaning, detail: f.detail, shows: f.shows };
  });
}

function situationRules(s: Situation): Rule[] | null {
  const { ctx } = s;
  const bids = ctx.ours.filter((o) => o.call !== 'P');
  const partnerLast = ctx.partnerLast;
  const pc = ctx.partnerLastCall;
  if (!bids.length) return overcalls(s);

  // Etter vår 1NT-innmelding, eller når de bare har doblet et kunstig bud, gjelder systemet som vanlig
  const first = bids[0].call;
  const system = (!s.theyOpened || first === '1N') && (s.quietSince || s.onlyDoubled);
  const simpleDoubled = !s.theyOpened && bids.length === 1 && !bids[0].mine && isBid(first) && level(first) === 1 && s.onlyDoubled && !s.quietSince;
  if (system && !simpleDoubled) {
    const rules = rulesFor(ctx.key);
    if (rules) return rules;
  }

  if (partnerLast?.dbl === 'takeout' && pc === 'X') return advanceDouble(s);
  if (partnerLast?.dbl === 'penalty' && pc === 'X') {
    const run = first === 'X' && level(s.high) === 1 && !bids.some((o) => o.mine);
    return [
      ...(run ? SUITS_DESC.map((x) => r(`2${x}`, `Svak: 0–4 hp og minst 5 ${nm(x)}`, { hp: [0, 4], len: { [x]: 5 } }, (h) => h.hp <= 4 && h.len[x] >= 5)) : []),
      pass('Pass: makker doblet til straff', [0, 37], 'Du er fornøyd med å spille mot doblet kontrakt.'),
    ];
  }

  // Makker har meldt, du har ikke
  if (!bids.some((o) => o.mine) && bids.length === 1 && isBid(first)) {
    const st = strain(first);
    if (s.theyOpened) {
      if (st !== 'N') return ctx.ours.some((o) => o.mine) ? null : advanceOvercall(s);
      if (level(first) === 2 && s.quietSince)
        return [
          ...MAJORS.map((M) => r(`4${M}`, `Utgang: 7+ hp og minst 6 ${nm(M)}`, { hp: [7, 15], len: { [M]: 6 }, trump: M }, (h) => h.hp >= 7 && h.len[M] >= 6)),
          r('3N', '8+ hp', { hp: [8, 15] }, (h) => h.hp >= 8),
          pass('Pass: 0–7 hp', [0, 7]),
        ];
      return null;
    }
    if (ctx.ours.length > 1) return null; // du har passet én gang allerede
    const q = s.theirs[s.theirs.length - 1].call;
    if (first === '1N') return ntInterference(s);
    if (level(first) === 1 && st !== 'N') {
      if (q === 'X') return respondAfterDouble(st);
      if (strain(q) === 'N') return level(q) === 1 ? respondAfterNT(st) : null;
      return respondAfterOvercall(s);
    }
    if (first === '2C')
      return [
        ...SUITS_DESC.filter((y) => !s.theirSuits.includes(y) && lowest(s.high, y) <= 4).map((y) =>
          r(makeBid(lowest(s.high, y), y), `Positivt: 8+ hp og minst 5 ${nm(y)}`, { hp: [8, 37], len: { [y]: 5 }, forcing: true }, (h) => h.hp >= 8 && h.len[y] >= 5)),
        pass('Pass: venter', [0, 12], 'Makkers 2♣ er krav, så makker melder igjen. Ess-svarene gjelder ikke etter innmeldingen.'),
      ];
    if ((level(first) === 2 || level(first) === 3) && st !== 'N' && first !== '2D') {
      const l = lowest(s.high, st);
      const have = level(first) === 3 ? 7 : 6;
      const list: Rule[] = [];
      if (isMajor(st) && l <= 4) list.push(r(`4${st}`, `Utgang eller sperre: minst ${10 - have} ${nm(st)}, eller 16+ hp`, { hp: [0, 20], len: { [st]: 2 }, trump: st }, (h) => h.len[st] >= 10 - have || (h.hp >= 16 && h.len[st] >= 2)));
      if (l === 3) list.push(r(`3${st}`, `Sperre: ${9 - have} ${nm(st)}`, { hp: [0, 15], len: { [st]: 3 }, trump: st }, (h) => h.len[st] >= 9 - have));
      return [...list, pass()];
    }
    return null;
  }

  // Du redoblet, og motstanderne har flyktet til en farge
  if (ctx.myLastCall === 'XX' && s.highIsTheirs && strain(s.high) !== 'N' && isBid(first)) {
    const t = strain(s.high) as Suit;
    const O = strain(first) as Suit;
    const nt = lowest(s.high, 'N');
    const lo = lowest(s.high, O);
    return [
      ...(isMajor(O) && lo <= 4 ? [r(`4${O}`, `Utgang: 13+ hp og minst 3 ${nm(O)}`, { hp: [13, 20], len: { [O]: 3 }, trump: O }, (h) => h.hp >= 13 && h.len[O] >= 3)] : []),
      r('X', `Straffedobling: minst 4 ${nm(t)}`, { hp: [10, 37], dbl: 'penalty', len: { [t]: 4 } }, (h) => h.len[t] >= 4 && h.top5[t] >= 2, 'Dere har mest poeng, og du har stikk i fargen deres.'),
      ...(lo <= 3 && isMajor(O) ? [r(makeBid(lo, O), `10–12 hp og minst 3 ${nm(O)}`, { hp: [10, 12], len: { [O]: 3 }, invite: true, trump: O }, (h) => h.len[O] >= 3)] : []),
      r('3N', '13+ hp med stopp i motstandernes farge', { hp: [13, 20] }, (h) => h.hp >= 13 && stopper(h, t)),
      ...(nt <= 2 ? [r(makeBid(nt, 'N'), '10–12 hp med stopp i motstandernes farge', { hp: [10, 12], invite: true }, (h) => stopper(h, t))] : []),
      ...SUITS_DESC.filter((y) => y !== t && y !== O && lowest(s.high, y) <= 3).map((y) =>
        r(makeBid(lowest(s.high, y), y), `10+ hp og minst 4 ${nm(y)}`, { hp: [10, 37], len: { [y]: 4 }, forcing: true }, (h) => h.len[y] >= 5 || (h.len[y] >= 4 && lowest(s.high, y) === 1))),
      ...(lo <= 3 ? [r(makeBid(lo, O), `10–12 hp og støtte til ${nm(O)}`, { hp: [10, 12], len: { [O]: 3 }, invite: true, trump: O }, (h) => h.len[O] >= 3)] : []),
      pass('Pass', [10, 12]),
    ];
  }

  // Din andre melding
  if (bids[0].mine && isBid(first)) {
    const mine = bids.filter((o) => o.mine);
    const theirsLast = s.theirs[s.theirs.length - 1]?.call;
    if (mine.length === 1) {
      const theirAnswers = bids.slice(1);
      if (first === '2C' && !s.theyOpened) {
        const rules = twoClubRebid().filter((x) => bidRank(x.call) > bidRank(s.high) && !s.theirSuits.includes(strain(x.call) as Suit));
        return rules;
      }
      if (!s.theyOpened && level(first) === 1 && strain(first) !== 'N') {
        if (!theirAnswers.length) return s.highIsTheirs ? openerReopens(s) : null;
        if (theirAnswers.length === 1) {
          if (partnerLast?.dbl === 'negative' && pc === 'X') return afterNegativeDouble(s);
          if (pc === 'XX')
            return [
              ...(strain(s.high) !== 'N' && s.highIsTheirs
                ? [r('X', 'Straffedobling: minst 4 kort i fargen deres', { hp: [11, 21], dbl: 'penalty' as const }, (h: HandInfo) => h.len[strain(s.high) as Suit] >= 4)]
                : []),
              pass('Pass: lar makker fortelle mer', [11, 21], 'Makker har 10+ hp og kommer til å melde igjen.'),
            ];
          if (isBid(pc!)) {
            if (s.highIsTheirs || theirsLast === 'X') if (!s.rhoPassed) return openerAfterInterference(s);
            // Etter innmelding er støtte på 3-trinnet konkurranse (8–12 hp), ikke en ren invitt
            if (strain(pc!) === strain(first) && level(pc!) === 3 && !partnerLast?.invite) {
              const O = strain(first) as Suit;
              return [
                ...(isMajor(O) ? [r(`4${O}`, 'Utgang: 16+ poeng', { hp: [15, 21], trump: O }, (h) => h.hp + h.lp >= 16)] : [r('3N', '16+ hp med stopp i motstandernes farge', { hp: [16, 21] }, (h) => h.hp >= 16 && s.theirSuits.every((t) => stopper(h, t)))]),
                pass('Pass: vanlig åpning', [11, 15]),
              ];
            }
            const base = openerRebid(first, pc!);
            if (base) {
              const ok = base.filter((x) => !isBid(x.call) || (bidRank(x.call) > bidRank(s.high) && !s.theirSuits.includes(strain(x.call) as Suit)));
              return ok.map((x) =>
                isBid(x.call) && strain(x.call) === 'N' ? { ...x, when: (h: HandInfo, c: Ctx) => x.when(h, c) && s.theirSuits.every((t) => stopper(h, t)) } : x);
            }
          }
        }
      }
      if (first === '1N' && theirAnswers.length === 1 && !s.rhoPassed && !s.theyOpened) {
        const target = partnerLast?.len && (Object.entries(partnerLast.len).find(([, n]) => n! >= 5)?.[0] as Suit | undefined);
        const l = target ? lowest(s.high, target) : 9;
        return [
          ...(target && l <= 3 ? [r(makeBid(l, target), `Minst 3 ${nm(target)}`, { hp: [15, 17] as [number, number], len: { [target]: 3 }, trump: target }, (h: HandInfo) => h.len[target] >= 3)] : []),
          pass('Pass: overlater avgjørelsen til makker', [15, 17]),
        ];
      }
    }
  }
  if (first === 'X' && bids[0].mine && bids.length === 2 && bids[0].shows?.dbl === 'takeout' && isBid(pc!) && strain(pc!) !== 'N') return doublerRebid(s);
  return null;
}
