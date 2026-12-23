// Bruker budsystemet til tre ting:
//  - chooseCall: hva en robot (eller fasiten) melder
//  - explainCall: hva et bud betyr i situasjonen
//  - evaluateCall: vurderer budet ditt mot systemet
import {
  type Hand,
  type HandInfo,
  type Seat,
  type Suit,
  SEAT_NAME,
  SUITS_DESC,
  SUIT_NAME,
  SUIT_SYMBOL,
  handInfo,
  isMajor,
  partnerOf,
} from '../engine/cards';
import {
  type Auction,
  type Call,
  callLabel,
  isBid,
  isLegal,
  lastBidIndex,
  level,
  makeBid,
  seatAt,
  strain,
  bidRank,
} from '../engine/auction';
import { type Ctx, type Knowledge, type Rule, type Shows, ruleOf20, rulesFor } from './system';
import { type Situation, competeRules, stopper } from './compete';
import { cfg, configVersion } from './config';

export interface Explanation {
  call: Call;
  meaning: string;
  detail?: string;
  shows: Shows;
  /** true når budet er en avtale i systemet, false for vurderingsbud. */
  system: boolean;
}

export interface Choice extends Explanation {}

export type Verdict = 'ok' | 'warn' | 'bad';
export interface Evaluation {
  call: Call;
  verdict: Verdict;
  recommended: Choice;
  yours: Explanation;
  text: string;
}

const emptyKnowledge = (): Knowledge => ({ hpMin: 0, hpMax: 37, len: { C: 0, D: 0, H: 0, S: 0 } });

function merge(k: Knowledge, s: Shows) {
  const min = Math.max(k.hpMin, s.hp[0]);
  const max = Math.min(k.hpMax, s.hp[1]);
  if (min <= max) {
    k.hpMin = min;
    k.hpMax = max;
  } else {
    k.hpMin = s.hp[0];
    k.hpMax = s.hp[1];
  }
  for (const [suit, n] of Object.entries(s.len ?? {})) k.len[suit as Suit] = Math.max(k.len[suit as Suit], n!);
}

const cache = new Map<string, Explanation>();
const keyOf = (a: Auction, i: number) => `${configVersion()}|${a.dealer}|${a.calls.slice(0, i + 1).join(',')}`;

/** Bygger situasjonen for den som skal melde bud nummer `upto`. */
export function buildCtx(a: Auction, upto: number): Ctx & { contested: boolean } {
  const me = seatAt(a, upto);
  const pa = partnerOf(me);
  const ours: Ctx['ours'] = [];
  const idx: number[] = [];
  let contested = false;
  let started = false;
  for (let i = 0; i < upto; i++) {
    const s = seatAt(a, i);
    const c = a.calls[i];
    if (s === me || s === pa) {
      if (!started && c === 'P') continue;
      started = true;
      ours.push({ call: c, mine: s === me });
      idx.push(i);
    } else if (c !== 'P') contested = true;
  }
  const k = { me: emptyKnowledge(), partner: emptyKnowledge() };
  let partnerLast: Shows | undefined;
  let myLast: Shows | undefined;
  idx.forEach((i, n) => {
    const e = explainCall(a, i);
    ours[n].shows = e.shows;
    merge(ours[n].mine ? k.me : k.partner, e.shows);
    if (ours[n].mine) myLast = e.shows;
    else partnerLast = e.shows;
  });
  const lastOf = (mine: boolean) => [...ours].reverse().find((o) => o.mine === mine)?.call;
  return {
    key: ours.map((o) => o.call).join('-'),
    ours,
    me: k.me,
    partner: k.partner,
    partnerLast,
    myLast,
    partnerLastCall: lastOf(false),
    myLastCall: lastOf(true),
    contested,
  };
}

/** Budrunden sett fra den som skal melde bud nummer `upto`, når motstanderne også har meldt. */
function situation(a: Auction, upto: number, ctx: Ctx): Situation | null {
  const me = seatAt(a, upto);
  const pa = partnerOf(me);
  const theirs: Situation['theirs'] = [];
  const theirSuits: Suit[] = [];
  let theyOpened: boolean | null = null;
  let ourFirst = -1;
  let passedBefore = false;
  let hi = -1;
  for (let i = 0; i < upto; i++) {
    const s = seatAt(a, i);
    const c = a.calls[i];
    const ours = s === me || s === pa;
    if (isBid(c)) hi = i;
    if (c !== 'P' && theyOpened === null) theyOpened = !ours;
    if (ours) {
      if (c !== 'P' && ourFirst < 0) ourFirst = i;
      if (c === 'P' && s === me && theyOpened) passedBefore = true;
      continue;
    }
    if (c === 'P') continue;
    const e = explainCall(a, i);
    theirs.push({ call: c, rho: i === upto - 1, shows: e.shows });
    const add = (x: Suit) => { if (!theirSuits.includes(x)) theirSuits.push(x); };
    for (const [x, n] of Object.entries(e.shows.len ?? {})) if (n! >= 4 && e.shows.dbl === undefined) add(x as Suit);
    if (c === '1C' && theirs.length === 1 && ourFirst < 0) add('C');
  }
  if (!theirs.length || hi < 0) return null;
  const since = a.calls.slice(ourFirst < 0 ? upto : ourFirst + 1, upto).filter((_, k) => {
    const s = seatAt(a, ourFirst + 1 + k);
    return s !== me && s !== pa;
  });
  const hiSeat = seatAt(a, hi);
  return {
    ctx,
    theirs,
    theirSuits,
    high: a.calls[hi],
    highIsTheirs: hiSeat !== me && hiSeat !== pa,
    rhoPassed: a.calls[upto - 1] === 'P',
    passout: upto >= 3 && a.calls[upto - 1] === 'P' && a.calls[upto - 2] === 'P',
    passedBefore,
    theyOpened: !!theyOpened,
    onlyDoubled: since.every((c) => c === 'P' || c === 'X'),
    quietSince: since.every((c) => c === 'P'),
  };
}

/** Avtalene som gjelder for bud nummer `upto`: systemet når bare vår side melder, ellers konkurransereglene. */
function rulesAt(a: Auction, upto: number, ctx: Ctx & { contested: boolean }): Rule[] | null {
  if (!ctx.contested) return rulesFor(ctx.key);
  const s = situation(a, upto, ctx);
  return s && competeRules(s);
}

/** Hva betyr bud nummer i i budrunden? */
export function explainCall(a: Auction, i: number): Explanation {
  const ck = keyOf(a, i);
  const hit = cache.get(ck);
  if (hit) return hit;
  const call = a.calls[i];
  const ctx = buildCtx(a, i);
  const rules = rulesAt(a, i, ctx);
  const rule = rules?.find((r) => r.call === call);
  const e: Explanation = rule
    ? { call, meaning: rule.meaning, detail: rule.detail, shows: rule.shows, system: true }
    : naturalExplain(call, ctx, a, i);
  cache.set(ck, e);
  return e;
}

/** Forklaring av et bud du vurderer å melde (før du sender det). */
export function explainCandidate(a: Auction, call: Call): Explanation {
  return explainCall({ ...a, calls: [...a.calls, call] }, a.calls.length);
}

// ---------- Vurderingsbud utenfor de faste avtalene ----------
function agreedTrump(ctx: Ctx, h?: HandInfo): Suit | undefined {
  const t = ctx.partnerLast?.trump ?? ctx.myLast?.trump;
  if (t) return t;
  if (!h) return undefined;
  const fits = SUITS_DESC.filter((s) => h.len[s] + ctx.partner.len[s] >= 8);
  const major = fits.find((s) => isMajor(s));
  if (major) return major;
  // Minor makker har meldt, og du har fire kort: regn det som tilpass
  const partnerMinor = (['C', 'D'] as Suit[]).find((m) => h.len[m] >= 4 && partnerBid(ctx, m));
  return fits[0] ?? partnerMinor;
}

/** Åpnet vår side med sterk 2♣? Da er budgivningen krav til utgang (unntatt etter åpners 2NT, 22–23 hp). */
function gameForcing2C(ctx: Ctx): boolean {
  return ctx.ours[0]?.call === '2C' && (ctx.ours[0].shows?.hp[0] ?? 0) >= 18 && !ctx.ours.some((o, i) => i > 0 && o.call === '2N');
}

/** Har en av dere stopp i alle fargene dere ikke har meldt naturlig? Makkers grandbud viser stopp. */
function allStopped(ctx: Ctx, h: HandInfo): boolean {
  const partnerNT = ctx.ours.some((o) => !o.mine && isBid(o.call) && strain(o.call) === 'N');
  if (partnerNT) return true;
  const bidByUs = (su: Suit) => ctx.ours.some((o, i) => isBid(o.call) && strain(o.call) === su && ((o.shows?.len?.[su] ?? 0) >= 2 || (i === 0 && o.call === '1C')));
  const stop = (su: Suit) => h.aces.includes(su) || (h.kings.includes(su) && h.len[su] >= 2) || (h.top[su] >= 1 && h.len[su] >= 3);
  return SUITS_DESC.every((su) => bidByUs(su) || stop(su));
}

/** Har makker meldt fargen naturlig i budrunden? Kunstige bud (Stayman, overføringer, 2♣ sterk) teller ikke. */
function partnerBid(ctx: Ctx, s: Suit): boolean {
  return ctx.ours.some(
    (o, i) => !o.mine && isBid(o.call) && strain(o.call) === s && ((o.shows?.len?.[s] ?? 0) >= 2 || (i === 0 && o.call === '1C')),
  );
}

function naturalExplain(call: Call, ctx: Ctx, a: Auction, i: number): Explanation {
  const hp: [number, number] = [0, 37];
  if (call === 'P') {
    if (!ctx.ours.some((o) => o.call !== 'P'))
      return { call, meaning: 'Pass: ingen bud å melde', detail: 'For svak til å åpne eller melde inn, eller ingen passende bud.', shows: { hp }, system: false };
    if (ctx.partnerLast?.forcing)
      return { call, meaning: 'Pass – men makkers bud er krav', detail: 'Makker har bedt deg melde en gang til. Pass kan føre til en dårlig kontrakt.', shows: { hp }, system: false };
    return { call, meaning: 'Pass: fornøyd med kontrakten', detail: 'Du har ikke mer å vise, eller dere er allerede i riktig kontrakt.', shows: { hp: [ctx.me.hpMin, ctx.me.hpMax] }, system: false };
  }
  if (call === 'X') {
    const li = lastBidIndex({ ...a, calls: a.calls.slice(0, i) });
    const high = li >= 0 ? a.calls[li] : undefined;
    const low = !!high && level(high) <= 2 && strain(high) !== 'N' && !ctx.ours.some((o) => o.call !== 'P');
    return low
      ? { call, meaning: 'Opplysningsdobling: 12+ hp', detail: 'Makker skal melde sin beste farge.', shows: { hp: [12, 37], dbl: 'takeout', forcing: true }, system: false }
      : { call, meaning: 'Straffedobling: du tror motstanderne går bet', detail: 'Makker passer som regel.', shows: { hp: [Math.max(8, ctx.me.hpMin), Math.max(17, ctx.me.hpMax)], dbl: 'penalty' }, system: false };
  }
  if (!isBid(call)) return { call, meaning: callLabel(call), shows: { hp }, system: false };
  if (strain(call) !== 'N' && !partnerBid(ctx, strain(call) as Suit)) {
    // Et bud i motstandernes farge er ikke naturlig
    const li = lastBidIndex({ ...a, calls: a.calls.slice(0, i) });
    const me = seatAt(a, i);
    const theirs = a.calls.slice(0, i).some((c, j) => seatAt(a, j) !== me && seatAt(a, j) !== partnerOf(me) && isBid(c) && strain(c) === strain(call) && ((explainCall(a, j).shows.len?.[strain(c) as Suit] ?? 0) >= 4 || c === '1C'));
    if (li >= 0 && theirs) return { call, meaning: `Motstandernes farge: ingen avtale`, detail: 'Systemet ditt bruker ikke bud i motstandernes farge (overmelding), så makker vet ikke hva du mener.', shows: { hp }, system: false };
  }
  const s = strain(call);
  const lvl = level(call);
  // Blackwood når en farge er avtalt
  const trump = agreedTrump(ctx);
  if (call === '4N' && !trump)
    return {
      call,
      meaning: 'Invitt til slem (kvantitativ 4NT)',
      detail: 'Ingen avtalt farge: makker melder 6NT med maksimum av det han har vist, ellers pass.',
      shows: { hp: [0, 37], invite: true },
      system: true,
    };
  if (call === '4N' && trump)
    return {
      call,
      meaning: 'Blackwood: spør etter ess',
      detail: cfg.blackwood === '3041'
        ? 'Svar (30/41): 5♣ = 0 eller 3, 5♦ = 1 eller 4, 5♥ = 2 uten trumfkonge, 5♠ = 2 med trumfkonge.'
        : 'Svar (14/30): 5♣ = 1 eller 4, 5♦ = 0 eller 3, 5♥ = 2 uten trumfkonge, 5♠ = 2 med trumfkonge.',
      shows: { hp: [15, 37], trump },
      system: true,
    };
  const prev = i > 0 ? a.calls[i - 2] : undefined; // makkers forrige bud
  if (prev === '4N' && lvl === 5 && s !== 'N' && trump) {
    const m: Record<string, string> = {
      C: cfg.blackwood === '3041' ? '0 eller 3 ess/nøkkelkort' : '1 eller 4 ess/nøkkelkort',
      D: cfg.blackwood === '3041' ? '1 eller 4 ess/nøkkelkort' : '0 eller 3 ess/nøkkelkort',
      H: '2 nøkkelkort uten trumfkongen',
      S: '2 nøkkelkort med trumfkongen',
    };
    return { call, meaning: `Svar på Blackwood: ${m[s]}`, shows: { hp: [0, 37] }, system: true };
  }
  const amOpener = ctx.ours.length > 0 && ctx.ours[0].mine;
  const responderLater = !amOpener && ctx.ours.some((o) => o.mine);
  if (s === 'N') {
    if (lvl >= 6) return { call, meaning: lvl === 7 ? 'Storeslem i grand' : 'Lilleslem i grand', shows: { hp }, system: false };
    if (responderLater && lvl === 1)
      return { call, meaning: '6–10 hp, balansert, ingen tilpass', detail: 'Ikke krav. Viser at du ikke har støtte til makkers farger.', shows: { hp }, system: false };
    if (responderLater && lvl === 2)
      return { call, meaning: 'Invitt: 11–12 hp, balansert', detail: 'Makker melder 3NT med mer enn minimum, ellers pass. Viser stopp i de umeldte fargene.', shows: { hp, invite: true }, system: false };
    if (responderLater && lvl === 3)
      return { call, meaning: 'Utgang i grand: 13+ hp, balansert', detail: 'Nok til utgang sammen med makkers åpning. Viser stopp i de umeldte fargene.', shows: { hp }, system: false };
    const what = lvl === 3 ? 'Utgang i grand' : lvl === 2 ? 'Invitt til 3NT' : 'Forslag om å spille i grand';
    return { call, meaning: what, detail: lvl === 3 ? 'Dere har nok til utgang, og ingen tilpass i major.' : undefined, shows: { hp, invite: lvl === 2 }, system: false };
  }
  const suit = s as Suit;
  const name = SUIT_NAME[suit];
  const isGameLevel = (isMajor(suit) && lvl === 4) || (!isMajor(suit) && lvl === 5);
  // Fargen er avtalt (begge har meldt den): 3 er invitt til utgang, 2 er delkontrakt
  const iBid = ctx.ours.some((o) => o.mine && isBid(o.call) && strain(o.call) === suit);
  if (lvl <= 3 && !isGameLevel && iBid && partnerBid(ctx, suit)) {
    if (lvl === 3)
      return { call, meaning: `Invitt til utgang i ${name}`, detail: 'Makker melder utgang med mer enn minimum av det han har vist.', shows: { hp: [Math.max(ctx.me.hpMin, 14), Math.max(ctx.me.hpMin, 18)], trump: suit, invite: true }, system: false };
    return { call, meaning: `Delkontrakt i ${name}`, shows: { hp: [ctx.me.hpMin, ctx.me.hpMax], trump: suit }, system: false };
  }
  // Tilbake til en farge makker har meldt: preferanse (billigste nivå) eller invitt (hopp)
  if (lvl <= 3 && !isGameLevel && partnerBid(ctx, suit)) {
    let prev: Call | undefined;
    for (let j = i - 1; j >= 0; j--) if (isBid(a.calls[j])) { prev = a.calls[j]; break; }
    const cheapest = prev ? (bidRank(makeBid(level(prev), suit)) > bidRank(prev) ? level(prev) : level(prev) + 1) : 1;
    // Å høyne fargen makker nettopp meldte, er en invitt; å gå tilbake til en tidligere farge er bare preferanse
    if (lvl === cheapest && !(prev && strain(prev) === suit && lvl === 3))
      return {
        call,
        meaning: `Støtte til makkers ${name}, 6–10 hp`,
        detail: new Set(ctx.ours.filter((o) => !o.mine && isBid(o.call) && strain(o.call) !== 'N').map((o) => strain(o.call))).size >= 2
          ? 'Minimum. Makker har vist to farger, og du viser hvilken du foretrekker (preferanse).'
          : 'Minimum. Viser støtte, ikke krav.',
        shows: { hp: [6, 10], len: { [suit]: 3 }, trump: suit },
        system: false,
      };
    return { call, meaning: `Invitt: støtte til makkers ${name}, 11–12 hp`, detail: 'Makker melder utgang med mer enn minimum.', shows: { hp: [11, 12], len: { [suit]: 4 }, trump: suit, invite: true }, system: false };
  }
  const support = ctx.partner.len[suit] >= 4 || (ctx.partner.len[suit] >= 3 && level(call) >= 3);
  if (!support && !isGameLevel && lvl <= 3 && ctx.ours.some((o) => o.mine)) {
    let prev: Call | undefined;
    for (let j = i - 1; j >= 0; j--) if (isBid(a.calls[j])) { prev = a.calls[j]; break; }
    const cheapest = prev ? (bidRank(makeBid(level(prev), suit)) > bidRank(prev) ? level(prev) : level(prev) + 1) : 1;
    const jump = lvl > cheapest;
    const rebid = ctx.ours.some((o) => o.mine && isBid(o.call) && strain(o.call) === suit);
    if (rebid && gameForcing2C(ctx) && amOpener)
      return { call, meaning: `Gjentar fargen: minst 6 ${name}`, detail: 'Krav: etter 2♣-åpning melder dere til utgang.', shows: { hp: [18, 37], len: { [suit]: 6 }, forcing: true }, system: false };
    if (rebid)
      return jump
        ? { call, meaning: `Invitt: minst 6 ${name}`, detail: amOpener ? '15–17 hp. Makker melder utgang med mer enn minimum.' : '11–12 hp. Makker melder utgang med mer enn minimum.', shows: { hp: amOpener ? [15, 17] : [11, 12], len: { [suit]: 6 }, invite: true }, system: false }
        : { call, meaning: `Gjentar fargen: minst 6 ${name}`, detail: amOpener ? 'Minimum, 11–14 hp.' : '6–10 hp. Ikke krav.', shows: { hp: amOpener ? [11, 14] : [6, 10], len: { [suit]: 6 } }, system: false };
    return jump
      ? { call, meaning: `Ny farge med hopp: sterk, minst 5 ${name}`, detail: 'Utgangskrav.', shows: { hp: amOpener ? [17, 37] : [13, 37], len: { [suit]: 5 }, forcing: true }, system: false }
      : { call, meaning: `Ny farge: minst 4 ${name}, krav én runde`, detail: 'Naturlig. Fjerde farge krav brukes ikke i ditt system, så budet viser fargen.', shows: { hp: amOpener ? [11, 21] : [10, 37], len: { [suit]: 4 }, forcing: true }, system: false };
  }
  let meaning: string;
  if (lvl === 7) meaning = `Storeslem i ${name}`;
  else if (lvl === 6) meaning = `Lilleslem i ${name}`;
  else if ((isMajor(suit) && lvl === 4) || (!isMajor(suit) && lvl === 5)) {
    const ownSuit = !support && ctx.ours.some((o) => o.mine && isBid(o.call) && strain(o.call) === suit);
    if (ownSuit)
      return { call, meaning: `Utgang i ${name}: lang egen farge (minst 6)`, detail: 'Fargen er god nok til å være trumf selv uten støtte fra makker.', shows: { hp, len: { [suit]: 6 }, trump: suit }, system: false };
    return { call, meaning: `Utgang i ${name}`, detail: `Viser tilpass i ${name} og nok poeng til utgang sammen med makker.`, shows: { hp, trump: suit }, system: false };
  } else if (support) meaning = `Støtte til makkers ${name}`;
  else meaning = `Naturlig: viser ${name}`;
  return {
    call,
    meaning,
    shows: { hp, len: support ? {} : { [suit]: ctx.me.len[suit] >= 4 ? 5 : 4 }, trump: support ? suit : undefined },
    system: false,
  };
}

// ---------- Hva er vist så langt ----------
export function shownText(k: Knowledge): string {
  const parts: string[] = [];
  if (k.hpMin > 0 || k.hpMax < 37) parts.push(k.hpMax >= 30 ? `${k.hpMin}+ hp` : `${k.hpMin}–${k.hpMax} hp`);
  const lens = SUITS_DESC.filter((s) => k.len[s] >= 3).map((s) => `${k.len[s]} ${SUIT_NAME[s]}`);
  if (lens.length) parts.push(`minst ${lens.join(' og ')}`);
  return parts.join(', ');
}

/** Det spilleren har vist med alle budene sine. */
export function shownBy(a: Auction, seat: Seat): Knowledge {
  const k = emptyKnowledge();
  a.calls.forEach((c, i) => { if (seatAt(a, i) === seat && c !== 'P') merge(k, explainCall(a, i).shows); });
  return k;
}

/** «Makker har vist … Du har vist …» for den som skal melde bud nummer `index`. */
export function shownSoFar(a: Auction, index: number): string {
  const ctx = buildCtx(a, index);
  if (!ctx.ours.some((o) => o.call !== 'P')) return '';
  const p = shownText(ctx.partner);
  const m = shownText(ctx.me);
  const seat = seatAt(a, index);
  const who = seat === 'S' ? ['Makker', 'Du'] : seat === 'N' ? ['Makker (deg)', 'Nord'] : [SEAT_NAME[partnerOf(seat)], SEAT_NAME[seat]];
  const out: string[] = [];
  if (p) out.push(`${who[0]} har vist ${p}.`);
  if (m) out.push(`${who[1]} har vist ${m}.`);
  return out.join(' ');
}

// ---------- Velg bud ----------
export function chooseCall(a: Auction, hand: Hand): Choice {
  const h = handInfo(hand);
  const ctx = buildCtx(a, a.calls.length);
  const rules = rulesAt(a, a.calls.length, ctx);
  if (rules) {
    for (const r of rules)
      if (isLegal(a, r.call) && r.when(h, ctx))
        return { call: r.call, meaning: r.meaning, detail: r.detail, shows: r.shows, system: true };
  }
  const s = ctx.contested ? situation(a, a.calls.length, ctx) : null;
  return judgement(a, h, ctx, s);
}

const legalOr = (a: Auction, c: Call | undefined) => (c && isLegal(a, c) ? c : undefined);

function cheapest(a: Auction, s: Suit | 'N'): Call | undefined {
  for (let l = 1; l <= 7; l++) if (isLegal(a, makeBid(l, s))) return makeBid(l, s);
  return undefined;
}

/** Bud etter skjønn når systemet ikke har en fast avtale: finn tilpass og riktig nivå. */
function judgement(a: Auction, h: HandInfo, ctx: Ctx, sit: Situation | null): Choice {
  const p = ctx.partner;
  const pMid = (p.hpMin + Math.min(p.hpMax, p.hpMin + 4)) / 2;
  const trump = agreedTrump(ctx, h);
  const total = h.hp + pMid + (trump ? h.lp : 0);
  const ourContract = (() => {
    const li = lastBidIndex(a);
    return li >= 0 && !sit?.highIsTheirs ? a.calls[li] : undefined;
  })();
  const pass = (why: string): Choice => ({ call: 'P', meaning: 'Pass', detail: why, shows: { hp: [ctx.me.hpMin, ctx.me.hpMax] }, system: false });
  const bid = (c: Call, meaning: string, detail: string): Choice => ({
    call: c,
    meaning,
    detail,
    shows: { hp: [Math.max(0, h.hp - 2), h.hp + 2], trump: trump && strain(c) === trump ? trump : undefined },
    system: false,
  });
  // Makkers siste bud er alltid to plasser før oss, så et krav gjelder nå.
  const gf = gameForcing2C(ctx);
  // Melder motstanderen til høyre, får makker en ny sjanse, og kravet faller bort
  const forcing = !!ctx.partnerLast?.forcing && (!sit || sit.rhoPassed);
  const roundTotal = Math.round(total);
  const fitText = trump ? `Dere har tilpass i ${SUIT_NAME[trump]} og` : 'Dere har';
  const ptsText = `${fitText} til sammen ca. ${roundTotal} poeng.`;

  // Grand krever stopp i fargene motstanderne har meldt (makkers eget grandbud viser stopp)
  const ntStops = !sit || ctx.ours.some((o) => !o.mine && isBid(o.call) && strain(o.call) === 'N') || sit.theirSuits.every((x) => stopper(h, x));

  // Svar på Blackwood
  const bwTrump = ctx.partnerLastCall === '4N' ? ctx.partnerLast?.trump : undefined;
  if (bwTrump) {
    const kc = h.aces.length + (h.kings.includes(bwTrump) ? 1 : 0);
    const zero3 = cfg.blackwood === '3041' ? '5C' : '5D';
    const one4 = cfg.blackwood === '3041' ? '5D' : '5C';
    const resp = kc === 0 || kc === 3 ? zero3 : kc === 1 || kc === 4 ? one4 : h.kings.includes(bwTrump) ? '5S' : '5H';
    if (isLegal(a, resp)) return bid(resp, 'Svar på Blackwood', `Du har ${kc} nøkkelkort (ess og trumfkonge).`);
  }
  // Svar på kvantitativ 4NT: si ja med maksimum
  if (ctx.partnerLastCall === '4N' && !bwTrump && ctx.partnerLast?.invite) {
    const mid = (ctx.me.hpMin + Math.min(ctx.me.hpMax, ctx.me.hpMin + 6)) / 2;
    if (h.hp + h.lp >= mid && legalOr(a, '6N')) return bid('6N', 'Takker ja: lilleslem i grand', `Du har den øvre delen av det du har vist (${h.hp} hp${h.lp ? ' og en lang farge' : ''}).`);
    return pass('Takker nei: du har minimum av det du har vist.');
  }
  // Etter eget Blackwood
  if (ctx.myLastCall === '4N' && ctx.myLast?.trump && trump && ctx.partnerLastCall && isBid(ctx.partnerLastCall) && level(ctx.partnerLastCall) === 5) {
    const mine = h.aces.length + (h.kings.includes(trump) ? 1 : 0);
    const r = strain(ctx.partnerLastCall);
    const zeroSuit = cfg.blackwood === '3041' ? 'C' : 'D';
    const opts = r === zeroSuit ? [0, 3] : r === 'C' || r === 'D' ? [1, 4] : [2];
    // 0 eller 3 (1 eller 4): velg ut fra makkers styrke – en sterk makker har neppe 0 nøkkelkort
    const possible = opts.filter((n) => n + mine <= 5);
    const theirs = (possible.length > 1 && ctx.partner.hpMin >= 12 ? Math.max(...possible) : possible[0]) ?? opts[0];
    const missing = 5 - mine - theirs;
    const slam = legalOr(a, makeBid(6, trump));
    if (missing <= 1 && slam) return bid(slam, `Lilleslem i ${SUIT_NAME[trump]}`, `Dere mangler bare ${missing} nøkkelkort.`);
    const stop = legalOr(a, makeBid(5, trump));
    return stop ? bid(stop, 'Stopper i 5', `Dere mangler ${missing} nøkkelkort.`) : pass(`Dere mangler ${missing} nøkkelkort.`);
  }
  // Makkers dobling ber deg melde (unntatt straffedobling)
  const mustAnswer = ctx.partnerLastCall === 'X' && ctx.partnerLast?.dbl !== 'penalty' && !!sit?.rhoPassed;
  if (sit?.highIsTheirs && !mustAnswer) return compete(a, h, ctx, sit, trump, total, ntStops, { bid, pass, ptsText });
  // Makker inviterte: takk ja med god hånd
  if (ctx.partnerLast?.invite) {
    const mid = (ctx.me.hpMin + Math.min(ctx.me.hpMax, ctx.me.hpMin + 6)) / 2;
    if (h.hp >= mid || total >= 25) {
      // Tilpass i minor: 3NT med jevn hånd og stopp i fargene ingen av dere har meldt, ellers 5 i minor
      const ntOk = h.balanced && allStopped(ctx, h) && ntStops;
      const game = trump && isMajor(trump) ? legalOr(a, makeBid(4, trump)) : trump && !ntOk ? legalOr(a, makeBid(5, trump)) ?? legalOr(a, '3N') : ntStops ? legalOr(a, '3N') : undefined;
      if (game) return bid(game, 'Takker ja til invitten', `Du har den øvre delen av det du har vist. ${ptsText}`);
    }
    if (!forcing) return pass('Takker nei til invitten: du har minimum.');
  }
  // Utgang: 4 i major, 5 i minor med ujevn hånd, ellers 3NT
  const gameCall = trump && isMajor(trump) ? makeBid(4, trump) : trump && (!h.balanced || !ntStops) ? makeBid(5, trump) : '3N';
  // Er vi i utgang? 3NT, 4 i major eller 5 i minor (4♣ er ikke utgang selv om det er høyere enn 3NT)
  const isGame = (c: Call) => {
    const st = strain(c);
    return level(c) >= (st === 'N' ? 3 : st === 'H' || st === 'S' ? 4 : 5);
  };
  const inGame = !!ourContract && (isGame(ourContract) || bidRank(ourContract) >= bidRank(gameCall));
  // Slem: regn med makkers minimum (sikker slem) og maksimum (invitt)
  const majorFit = trump && isMajor(trump) ? trump : undefined;
  const extra = majorFit ? h.lp : 0;
  const minTotal = h.hp + p.hpMin + extra;
  const maxTotal = h.hp + Math.min(p.hpMax, p.hpMin + 6) + extra;
  const slamText = `Dere har ${minTotal === maxTotal ? minTotal : `${minTotal}–${maxTotal}`} poeng til sammen.`;
  const inSlam = ourContract && level(ourContract) >= 6;
  if (majorFit && !inSlam && (minTotal >= 33 || total >= 33)) {
    if (agreedTrump(ctx) && legalOr(a, '4N') && ctx.myLastCall !== '4N')
      return bid('4N', 'Blackwood: spør etter ess', `${slamText} Slem kan være mulig – spør etter nøkkelkort først.`);
    if (minTotal >= 33 && legalOr(a, makeBid(6, majorFit))) return bid(makeBid(6, majorFit), `Lilleslem i ${SUIT_NAME[majorFit]}`, slamText);
  }
  if (!majorFit && !inSlam) {
    if (minTotal >= 37 && legalOr(a, '7N')) return bid('7N', 'Storeslem i grand', slamText);
    if (minTotal >= 33 && legalOr(a, '6N')) return bid('6N', 'Lilleslem i grand', slamText);
    if (maxTotal >= 33 && legalOr(a, '4N') && ctx.myLastCall !== '4N' && ctx.partnerLastCall !== '4N')
      return bid('4N', 'Invitt til slem (kvantitativ 4NT)', `${slamText} Makker melder 6NT med maksimum.`);
  }
  // Makker meldte 3NT, men du har en lang, god major og en kort farge: spill i fargen din
  if ((ctx.partnerLastCall === '3N' || (gf && !inGame)) && !inSlam) {
    const own = (['S', 'H'] as Suit[]).find(
      (m) => ctx.ours.some((o) => o.mine && isBid(o.call) && strain(o.call) === m) && h.len[m] >= 6 && h.top[m] >= 2 &&
        (h.len[m] >= 7 || SUITS_DESC.some((x) => h.len[x] <= 1)),
    );
    // Over 3NT: utgang i fargen. I et utgangskrav: gjenta fargen så billig som mulig, så makker får plass.
    const g = own && (ctx.partnerLastCall === '3N' ? legalOr(a, makeBid(4, own)) : cheapest(a, own));
    if (own && g)
      return bid(g, level(g) >= 4 ? `Utgang i ${SUIT_NAME[own]}: lang egen farge` : `Gjentar fargen: minst 6 ${SUIT_NAME[own]}`,
        `Med ${h.len[own]} ${SUIT_NAME[own]} og en kort farge spiller det bedre i ${SUIT_NAME[own]} enn i grand.`);
  }
  // Utgang i minor (5♣/5♦) krever omtrent 28 poeng; 3NT er bare aktuelt med jevn hånd
  const minorFit = trump && !isMajor(trump);
  const gameNeed = minorFit && gameCall !== '3N' ? 28 : 25;
  if (total >= gameNeed && !inGame && legalOr(a, gameCall) && (gameCall !== '3N' || ntStops))
    return bid(gameCall, `Utgang i ${trump && gameCall !== '3N' ? SUIT_NAME[trump] : 'grand'}`, `${ptsText} Det holder til utgang.`);
  const iInvited = !!ctx.myLast?.invite;
  if (total >= 23 && total < gameNeed && !inGame && !iInvited) {
    const inv = trump ? legalOr(a, makeBid(3, trump)) : ntStops ? legalOr(a, '2N') : undefined;
    if (inv) {
      const c = bid(inv, 'Invitt til utgang', `${ptsText} Utgang er mulig hvis makker har maks.`);
      return { ...c, shows: { ...c.shows, invite: true } };
    }
  }
  if (!forcing && !(gf && !inGame)) return pass(inGame ? 'Dere er i utgang allerede.' : `${ptsText} Det er ikke nok til mer.`);
  // Makker har krevd: finn et naturlig bud
  if (mustAnswer && ctx.partnerLast?.dbl === 'support') {
    const y = Object.keys(ctx.partnerLast.len ?? {})[0] as Suit;
    const c = cheapest(a, y);
    if (c) return bid(c, `Tilbake til ${SUIT_NAME[y]}`, `Makker har vist nøyaktig 3 ${SUIT_NAME[y]}, så dere har minst ${h.len[y] + 3} til sammen.`);
  }
  const fitBid = trump ? cheapest(a, trump) : undefined;
  if (fitBid) return bid(fitBid, `Støtte til makkers ${SUIT_NAME[trump!]}`, 'Makker har krevd, og dere har tilpass.');
  const nt = h.balanced && ntStops ? cheapest(a, 'N') : undefined;
  if (nt && level(nt) <= 3) return bid(nt, 'Naturlig', 'Makker har krevd. Balansert hånd.');
  const theirs = sit?.theirSuits ?? [];
  const longest = SUITS_DESC.filter((x) => !theirs.includes(x)).reduce((b, x) => (h.len[x] > h.len[b] ? x : b), theirs.includes('S') ? (theirs.includes('H') ? 'D' : 'H') : 'S' as Suit);
  const own = cheapest(a, longest);
  return own ? bid(own, `Viser ${SUIT_NAME[longest]}`, 'Makker har krevd. Du viser din lengste farge.') : pass('Ingen fornuftige bud.');
}

/** Motstanderne har siste bud, og ingen fast avtale gjelder: utgang, konkurranse på delkontrakt, straffedobling eller pass. */
function compete(
  a: Auction, h: HandInfo, ctx: Ctx, sit: Situation, trump: Suit | undefined, total: number, ntStops: boolean,
  say: { bid: (c: Call, m: string, d: string) => Choice; pass: (why: string) => Choice; ptsText: string },
): Choice {
  const { bid, pass, ptsText } = say;
  const lvl = level(sit.high);
  const theirStrain = strain(sit.high);
  const theirGame = lvl >= (theirStrain === 'N' ? 3 : isMajor(theirStrain) ? 4 : 5);
  const fit = trump && !sit.theirSuits.includes(trump) ? trump : undefined;
  const trumps = fit ? h.len[fit] + ctx.partner.len[fit] : 0;
  const doubled = a.calls[a.calls.length - 1] === 'X' || a.calls[a.calls.length - 2] === 'X' || a.calls[a.calls.length - 3] === 'X';
  // Utgang når dere har poengene
  if (fit && trumps >= 8) {
    const g = legalOr(a, makeBid(isMajor(fit) ? 4 : 5, fit));
    if (g && total >= (isMajor(fit) ? 25 : 28)) return bid(g, `Utgang i ${SUIT_NAME[fit]}`, `${ptsText} Det holder til utgang.`);
  }
  if (ntStops && !theirGame && total >= 25 && legalOr(a, '3N')) return bid('3N', 'Utgang i grand', `${ptsText} Du har stopp i motstandernes farge.`);
  // Straffedobling: dere har klart mest poeng, og motstanderne er høyt oppe
  const trumpLen = theirStrain === 'N' ? 4 : h.len[theirStrain];
  const sure = h.hp + ctx.partner.hpMin;
  if (!doubled && ctx.ours.some((o) => !o.mine && o.call !== 'P') && legalOr(a, 'X') && lvl >= 3 && sure >= (theirGame ? 23 : 22) && (trumpLen >= 3 || (theirGame && trumpLen >= 2)))
    return { ...bid('X', 'Straffedobling', `Dere har minst ${sure} hp til sammen, så motstanderne har meldt for høyt.`), shows: { hp: [Math.max(0, h.hp - 2), h.hp + 2], dbl: 'penalty' } };
  // Kampen om delkontrakten: meld så høyt som dere har trumf til sammen
  if (fit && trumps >= 8 && !theirGame) {
    const l = level(sit.high) + (bidRank(makeBid(lvl, fit)) > bidRank(sit.high) ? 0 : 1);
    const c = legalOr(a, makeBid(l, fit));
    if (c && l <= 3 && trumps >= l + 6 && total >= (l === 3 ? 20 : 18))
      return bid(c, `Kjemper om kontrakten i ${SUIT_NAME[fit]}`, `Dere har minst ${trumps} ${SUIT_NAME[fit]} til sammen. Da kan dere som regel melde til ${trumps} stikk.`);
  }
  return pass(theirGame ? 'Motstanderne er i utgang, og dere har ikke nok til å doble eller melde over.' : `${ptsText} La motstanderne spille.`);
}

// ---------- Vurdering av ditt bud ----------
export function handFacts(hand: Hand): string {
  const h = handInfo(hand);
  const parts = SUITS_DESC.map((s) => `${h.len[s]} ${SUIT_NAME[s]}`);
  return `Du har ${h.hp} hp og ${parts.slice(0, 3).join(', ')} og ${parts[3]}.`;
}

export function evaluateCall(a: Auction, hand: Hand, call: Call): Evaluation {
  const rec = chooseCall(a, hand);
  const yours = explainCandidate(a, call);
  const h = handInfo(hand);
  const ctx = buildCtx(a, a.calls.length);
  const facts = handFacts(hand);
  const L = callLabel;
  if (call === rec.call) {
    return { call, verdict: 'ok', recommended: rec, yours, text: `${L(call)}: ${rec.meaning.toLowerCase()}. ${rec.detail && !rec.system ? rec.detail.replace(/\.?$/, '. ') : ''}${facts}` };
  }
  // Åpning med 11 hp som mangler litt på fordelingskravet: en grensesak, ikke en feil
  const opening = !a.calls.some(isBid);
  if (opening && rec.call === 'P' && h.hp === 11 && isBid(call) && level(call) === 1 && strain(call) !== 'N' && h.len[strain(call) as Suit] >= 3) {
    const longest = SUITS_DESC.map((x) => h.len[x]).sort((x, y) => y - x);
    const rule =
      cfg.minOpen === '12'
        ? 'Du har valgt at åpning krever minst 12 hp (Innstillinger), så med 11 hp passer du.'
        : `Med 11 hp åpner systemet bare med god fordeling: hp + lengdepoeng minst 14, eller regelen om 20 ` +
          `(hp + antall kort i de to lengste fargene minst 20). Du har ${h.hp} + ${h.lp} = ${h.hp + h.lp} poeng, ` +
          `og ${h.hp} + ${longest[0]} + ${longest[1]} = ${ruleOf20(h)} etter regelen om 20.`;
    return {
      call,
      verdict: 'warn',
      recommended: rec,
      yours,
      text: `${L(call)} er en grensesak. ${rule} Mange ville åpnet likevel, så det er ingen stor feil. ${facts}`,
    };
  }
  // Pass med 11 hp der systemet åpner på grunn av god fordeling: også en grensesak
  if (opening && call === 'P' && h.hp === 11 && isBid(rec.call) && level(rec.call) === 1) {
    return {
      call,
      verdict: 'warn',
      recommended: rec,
      yours,
      text: `Pass er en grensesak. Med 11 hp åpner systemet når fordelingen er god (hp + lengdepoeng minst 14, eller regelen om 20: ${ruleOf20(h)} her), så ${L(rec.call)} er litt bedre. ${facts}`,
    };
  }
  // Også et systembud som passer hånden (men med lavere prioritet)?
  const rules = rulesAt(a, a.calls.length, ctx);
  // Pass står alltid sist som «ellers», så den passer bare når ikke noe annet gjør det
  const alsoFits = call !== 'P' && rules?.some((r) => r.call === call && r.when(h, ctx));
  // I konkurranse er mange bud skjønn: ville budet vært riktig med ett hp mer eller mindre, er det en grensesak
  const close =
    ctx.contested &&
    [-1, 1].some((d) => {
      const rule = rules?.find((r) => isLegal(a, r.call) && r.when({ ...h, hp: h.hp + d }, ctx));
      return rule?.call === call;
    });
  const verdict: Verdict = alsoFits || close || !rec.system ? 'warn' : 'bad';
  const why = (rec.system ? `${L(rec.call)} betyr «${rec.meaning.toLowerCase()}»` : `${L(rec.call)}: ${rec.detail ?? rec.meaning}`).replace(/\.$/, '');
  const text =
    verdict === 'warn'
      ? `${L(call)} kan forsvares, men ${L(rec.call)} er bedre. ${why}. ${facts}`
      : `Systemet anbefaler ${L(rec.call)}. ${why}. ${L(call)} viser derimot «${yours.meaning.toLowerCase().replace(/^pass: /, '')}». ${facts}`;
  return { call, verdict, recommended: rec, yours, text };
}

export const suitText = (s: Suit) => `${SUIT_SYMBOL[s]} ${SUIT_NAME[s]}`;
