import { useEffect, useState } from 'react';
import { type Hand, type Seat, type Strain, SEAT_NAME, SUITS_DESC, SUIT_NAME, SUIT_SYMBOL, handInfo, isRed, rankLabel } from '../engine/cards';
import { bidRank, contract, seatAt, strain as strainOf, level as levelOf } from '../engine/auction';
import { explainCall, shownBy } from '../bidding/engine';
import { type Session, recommendedAuction } from '../bidding/practice';
import { type PlayState, defending, isMine, leadAdvice, nsTricks, trickWinner, tricks as tricksOf } from '../play/game';
import { type BestContract, type ContractOdds, type Line, contractOdds, honourName, type PlayAnalysis, type PlayNote, bestContract, bestLine, cardText, contractScore, explainNote, explainSafer, planSummary, recoveredBy, suggestion, unlucky } from '../play/analysis';
import { signalReview, signalText } from '../play/signals';
import { BidText, doubledText } from './Bid';
import { LineViewer } from './LineViewer';

const VERDICT = { ok: '✓ Riktig', warn: '! Akseptabelt', bad: '✗ Feil' } as const;
const TRICK_POS: Record<Seat, [number, number]> = { N: [37, 2], S: [37, 59], W: [0, 30], E: [74, 30] };
const FROM: Record<Seat, [string, string]> = { N: ['0', '-40px'], S: ['0', '40px'], W: ['-40px', '0'], E: ['40px', '0'] };

function HandText({ seat, hand, ns, style }: { seat: Seat; hand: Hand; ns?: boolean; style: React.CSSProperties }) {
  return (
    <div className={`hd${ns ? ' ns' : ''}`} style={style}>
      <b>
        {SEAT_NAME[seat]}
        <span className="hpx">{handInfo(hand).hp} hp</span>
      </b>
      {SUITS_DESC.map((s) => (
        <span key={s}>
          <br />
          <span className={isRed(s) ? 'rr' : ''}>
            {SUIT_SYMBOL[s]} {hand.filter((c) => c.suit === s).map((c) => rankLabel(c.rank)).join(' ') || '–'}
          </span>
        </span>
      ))}
    </div>
  );
}

const SHORT: Record<Seat, string> = { N: 'N', E: 'Ø', S: 'S', W: 'V' };

function LineView({ play, note, line, title }: { play: PlayState; note: PlayNote; line: Line; title: React.ReactNode }) {
  const start = Math.floor(note.index / 4) * 4;
  const seq = [...play.plays.slice(start, note.index), ...line.plays];
  const groups = [];
  for (let i = 0; i < seq.length; i += 4) groups.push(seq.slice(i, i + 4));
  return (
    <div className="line">
      <p className="lt">{title} <span className="tag ok">{line.ns} stikk til dere</span></p>
      <ol start={start / 4 + 1}>
        {groups.map((g, i) => {
          const w = g.length === 4 ? trickWinner(g, play.trump) : null;
          return (
            <li key={i}>
              {g.map((x, k) => (
                <span key={k} className={x.seat === w ? 'win' : ''}>
                  {SHORT[x.seat]} <span className={isRed(x.card.suit) ? 'red' : ''}>{cardText(x.card)}</span>
                </span>
              ))}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function Suggestion({ play, note, max = 5 }: { play: PlayState; note: PlayNote; max?: number }) {
  const steps = suggestion(play, note, max);
  const [open, setOpen] = useState(false);
  const lines = note.lines!;
  const alt = note.best[note.best.length - 1];
  const actual = nsTricks(play);
  const them = defending(play) ? 'spillefører' : 'motspillet';
  const Best = defending(play) ? 'beste spill fra spillefører' : 'beste motspill';
  if (!steps.length) return null;
  return (
    <div className="sugg">
      {open && <LineViewer play={play} note={note} onClose={() => setOpen(false)} />}
      <p className="sugg-t">
        Forslag til spill: {cardText(alt)} gir {lines.better.ns} stikk, {cardText(note.card)} gir {lines.yours.ns} – med perfekt spill fra alle herfra.
      </p>
      <ol>{steps.map((x, i) => <li key={i}>{x.replace(/^Stikk \d+: /, '')}</li>)}</ol>
      <p className="why" style={{ margin: '4px 0 0' }}>
        {actual > lines.yours.ns
          ? `Du fikk ${actual} stikk fordi ${them} gjorde feil senere. Mot ${Best} hadde ${cardText(note.card)} gitt ${lines.yours.ns}, mens ${cardText(alt)} sikrer ${lines.better.ns} uansett hva ${them} gjør.`
          : `Begge er regnet med perfekt spill herfra, så det ekstra stikket kan ikke ${them} ta fra deg.`}
      </p>
      <button className="btn ghost" style={{ marginTop: 8 }} onClick={() => setOpen(true)}>Vis stikk for stikk</button>
    </div>
  );
}

function Why({ play, note }: { play: PlayState; note: PlayNote }) {
  const [lines, setLines] = useState<{ yours: Line; better: Line } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => setLines(null), [note.index]);
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [note.index]);
  const alt = note.best[note.best.length - 1];
  if (!alt) return null;
  const shown = lines ?? (open && note.lines ? note.lines : null);
  if (!shown)
    return (
      <button className="btn ghost" style={{ marginTop: 8 }} disabled={busy} onClick={async () => {
        if (note.lines) { setOpen(true); return; }
        setBusy(true);
        const [yours, better] = await Promise.all([bestLine(play, note.index, note.card), bestLine(play, note.index, alt)]);
        setLines({ yours, better });
        setBusy(false);
      }}>{busy ? 'Regner …' : note.lines ? 'Sammenlign med det du spilte' : 'Vis hvorfor'}</button>
    );
  return (
    <div className="why2">
      <p className="why" style={{ margin: '8px 0 4px' }}>Begge fortsettelsene er spilt med perfekt spill fra alle fire. Fet: vinneren av stikket.</p>
      <LineView play={play} note={note} line={shown.yours} title={<>Med {cardText(note.card)}, slik du spilte:</>} />
      <LineView play={play} note={note} line={shown.better} title={<>Med {cardText(alt)} i stedet:</>} />
    </div>
  );
}

interface Props {
  session: Session;
  play: PlayState | null;
  analysis: PlayAnalysis | null;
  onNew: () => void;
  onReplay: () => void;
  onPlay: () => void;
  onShare: () => void;
  shareMsg: string;
  onRewind: (index: number) => void;
}

/** Motspillet: hvordan gikk det, hva var mulig, og hva med utspillet? */
function DefenceResult({ play, level, call, doubled, analysis, errors }: { play: PlayState; level: number; call: string; doubled: '' | 'X' | 'XX'; analysis: PlayAnalysis | null; errors: number }) {
  const ns = nsTricks(play);
  const ew = 13 - ns;
  const need = level + 6;
  const target = 14 - need;
  const beaten = ns >= target;
  const lead = play.plays[0];
  const advice = lead.seat === 'S' ? leadAdvice({ ...play, plays: [] }, 'S') : null;
  const same = advice && advice.card.suit === lead.card.suit && advice.card.rank === lead.card.rank;
  const leadCost = analysis?.notes.find((n) => n.index === 0);
  return (
    <>
      <li>
        <b>
          <BidText call={call} />{doubledText(doubled)} av {SEAT_NAME[play.declarer]}: de tok {ew} stikk –{' '}
          {beaten ? `${need - ew} bet. Dere beitet kontrakten!` : `kontrakten står${ew > need ? ` med ${ew - need} overstikk` : ''}.`}
        </b>{' '}
        Dere tok {ns} stikk og trengte {target} for å beite den.{' '}
        {!analysis ? 'Analyserer spillet …'
          : ns > analysis.start ? `Med beste spill fra alle hadde dere fått ${analysis.start}, så spillefører hjalp dere.${errors ? ' Du kunne likevel tatt flere – se under.' : ''}`
          : ns < analysis.start ? `Med beste spill fra alle kunne dere tatt ${analysis.start}${analysis.start >= target && !beaten ? ', og da hadde kontrakten gått bet' : ''}.`
          : `Det er like mange som er mulig med beste spill fra alle.${!beaten ? ' Kontrakten kunne ikke beites.' : ''}`}
      </li>
      {advice && (
        <li>
          <b>Utspillet:</b> du spilte ut {cardText(lead.card)}{same ? ', som er standardutspillet' : `. Standardutspillet er ${cardText(advice.card)}`}. {advice.reason}
          {same && leadCost ? ' Akkurat her kostet det et stikk, men det kunne du ikke vite.' : ''}
        </li>
      )}
    </>
  );
}

/** Markeringene dine: hvor mange som stemte, og ett eksempel der kortet sa noe annet enn hånden din. */
function Signals({ play }: { play: PlayState }) {
  const { total, missed } = signalReview(play, 'S');
  if (!total) return null;
  if (!missed.length)
    return <li><b>Markeringene dine:</b> {total === 1 ? 'du markerte én gang, og kortet stemte med hånden din.' : `alle ${total} stemte med hånden din.`} Makker kunne stole på dem.</li>;
  const m = missed[0];
  // Hva makker gjorde neste gang makker spilte ut
  const next = tricksOf(play).completed.find((t, i) => i > Math.floor(m.index / 4) && t.cards[0].seat === 'N');
  const led = next?.cards[0].card.suit;
  const no = next ? tricksOf(play).completed.indexOf(next) + 1 : 0;
  const after =
    m.signal.kind === 'fortsett' && led && led !== m.card.suit ? ` Makker spilte ${SUIT_NAME[led]} i stikk ${no} i stedet for å fortsette.`
    : m.signal.kind === 'bytt' && led === m.card.suit ? ` Makker fortsatte med fargen i stikk ${no}.`
    : '';
  return (
    <li>
      <b>Markering i stikk {Math.floor(m.index / 4) + 1}:</b> makker leste {cardText(m.card)} slik: {signalText(m.read)}. Hånden din tilsa {cardText(m.signal.card)} – {signalText(m.signal)}.{after}
      {total > 1 && ` ${total - missed.length} av ${total} markeringer stemte.`}
    </li>
  );
}

/** Motstanderne fikk kontrakten: var det riktig å la dem spille? */
function Theirs({ call, doubled, declarer, best }: { call: string; doubled: '' | 'X' | 'XX'; declarer: Seat; best: BestContract }) {
  const st = strainOf(call) as Strain;
  const lvl = levelOf(call);
  const dd = best.theirs.find((r) => r.strain === st)?.tricks ?? 0;
  const need = lvl + 6;
  const theirScore = contractScore(st, lvl, dd, doubled);
  // Beste kontrakt dere kunne meldt over: en som står, eller et offer som koster mindre enn deres kontrakt gir
  const over = best.results
    .filter((r) => r.strain === 'N' || best.fits.includes(r.strain))
    .map((r) => {
      const low = bidRank(`${lvl}${r.strain}`) > bidRank(call) ? lvl : lvl + 1;
      // Holder stikkene til utgang eller slem, er det den dere ville meldt
      const game = r.strain === 'N' ? 3 : r.strain === 'H' || r.strain === 'S' ? 4 : 5;
      const max = r.tricks - 6;
      const min = Math.max(low, max >= 6 ? max : max >= game ? game : low);
      return { call: `${min}${r.strain}`, tricks: r.tricks, makes: r.tricks >= min + 6, score: contractScore(r.strain, min, r.tricks, r.tricks >= min + 6 ? '' : 'X'), min };
    })
    .filter((r) => r.min <= 7)
    .sort((a, b) => b.score - a.score)[0];
  // Et offer må spare noe som monner for å være verdt å nevne
  const better = over && over.score > -theirScore + (over.makes ? 0 : 90) ? over : undefined;
  return (
    <li>
      <b><BidText call={call} />{doubledText(doubled)} av {SEAT_NAME[declarer]}:</b>{' '}
      med perfekt spill fra alle tar motstanderne {dd} stikk, så kontrakten {dd >= need ? 'står' : `går ${need - dd} bet`}.{' '}
      {better
        ? better.makes
          ? <>Med alle kortene synlige kunne dere meldt <BidText call={better.call} />, som står med {better.tricks} stikk. Det kan være vanskelig å vite ved bordet.</>
          : <>Med alle kortene synlige ville <BidText call={better.call} /> kostet mindre, selv doblet og {better.min + 6 - better.tricks} bet. Et slikt offer er vanskelig å finne, så det er ingen feil å passe.</>
        : 'Selv med alle kortene synlige hadde dere ingen kontrakt som ga mer.'}
    </li>
  );
}

/** Gjennomgang: alle hender, tips, budrunden bud for bud og spilleføringen stikk for stikk. */
export function Review({ session, play, analysis, onNew, onReplay, onPlay, onShare, shareMsg, onRewind }: Props) {
  const { deal, auction, evaluations } = session;
  const c = contract(auction);
  const theirs = !!c && (c.declarer === 'E' || c.declarer === 'W');
  const [tab, setTab] = useState<'tips' | 'bud' | 'spill'>('tips');
  const [best, setBest] = useState<BestContract | null>(null);
  const tricks = play ? tricksOf(play).completed : [];
  const costIdx = (i: number) => analysis?.notes.filter((n) => Math.floor(n.index / 4) === i) ?? [];
  const firstCost = tricks.findIndex((_, i) => costIdx(i).some((n) => isMine(play!, n.seat)));
  const [sel, setSel] = useState(Math.max(0, firstCost));
  useEffect(() => setSel(Math.max(0, firstCost)), [firstCost]);
  useEffect(() => {
    let live = true;
    bestContract(deal).then((b) => live && setBest(b)).catch(() => {});
    return () => { live = false; };
  }, [deal]);

  // Når en høyere kontrakt (utgang eller slem) sto, men poengene ikke tilsier at dere skulle meldt den:
  // hvor ofte står den over andre fordelinger av motspillernes kort?
  const [odds, setOdds] = useState<ContractOdds | null>(null);
  useEffect(() => {
    setOdds(null);
    const bb = best?.best;
    if (!bb || !c || theirs || bb.call === c.call) return;
    const gameLevel = (st: string) => (st === 'N' ? 3 : st === 'H' || st === 'S' ? 4 : 5);
    const lvl = (x: string) => Number(x[0]);
    const higher = lvl(bb.call) >= 6 ? lvl(c.call) < 6 : lvl(bb.call) >= gameLevel(bb.call.slice(1)) && lvl(c.call) < gameLevel(c.call.slice(1));
    if (!higher) return;
    let live = true;
    contractOdds(deal, bb.call, bb.declarer, 20, session.opps ? { E: shownBy(auction, 'E'), W: shownBy(auction, 'W') } : undefined).then((o) => live && setOdds(o)).catch(() => {});
    return () => { live = false; };
  }, [best, deal, c?.call]);

  const evs = Object.entries(evaluations).map(([i, e]) => ({ i: Number(i), ...e }));
  const misses = evs.filter((e) => e.verdict !== 'ok');
  const okCount = evs.length - misses.length;
  const level = c ? levelOf(c.call) : 0;
  const trump = c ? (strainOf(c.call) as Strain) : 'N';
  const made = play ? nsTricks(play) : 0;
  const nsNotes = analysis?.notes.filter((n) => play && isMine(play, n.seat)) ?? [];
  const taken = 13 - made; // stikk til Øst/Vest
  const realErrors = nsNotes.filter((n) => !unlucky(n));

  const center = () => {
    if (tab === 'spill' && play && tricks[sel])
      return (
        <div className="tz" key={sel}>
          {tricks[sel].cards.map((x, k) => {
            const [l, t] = TRICK_POS[x.seat];
            const [dx, dy] = FROM[x.seat];
            return (
              <div key={k} className={`cd fc${isRed(x.card.suit) ? ' r' : ''}`} data-s={SUIT_SYMBOL[x.card.suit]}
                style={{ left: l, top: t, ['--dx' as string]: dx, ['--dy' as string]: dy, animationDelay: `${k * 110}ms` }}>
                <span>{rankLabel(x.card.rank)}</span>
                <em>{SUIT_SYMBOL[x.card.suit]}</em>
              </div>
            );
          })}
        </div>
      );
    return (
      <div className="badge">
        {c ? <BidText call={c.call} /> : 'Pass'}
        <small>{c ? `${doubledText(c.doubled).trim()} av ${SEAT_NAME[c.declarer]}${play ? ` · ${theirs ? taken : made} stikk` : ''}` : 'Alle passet'}</small>
      </div>
    );
  };

  return (
    <section className="view" id="v-rev">
      <div className="rail">
        <div className="felt">
          <HandText seat="N" hand={deal.N} ns style={{ left: '50%', top: 8, transform: 'translateX(-50%)' }} />
          <HandText seat="W" hand={deal.W} style={{ left: 12, top: '50%', transform: 'translateY(-50%)' }} />
          <HandText seat="E" hand={deal.E} style={{ right: 12, top: '50%', transform: 'translateY(-50%)', textAlign: 'right' }} />
          <HandText seat="S" hand={deal.S} ns style={{ left: '50%', bottom: 8, transform: 'translateX(-50%)' }} />
          {center()}
        </div>
      </div>
      <div className="panel">
        <div className="ph">
          <h2>Gjennomgang</h2>
          {evs.length > 0 && (
            <span className={`tag ${misses.length === 0 ? 'ok' : misses.some((m) => m.verdict === 'bad') ? 'bad' : 'warn'}`}>
              {okCount} av {evs.length} bud stemte
            </span>
          )}
        </div>
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'tips'} onClick={() => setTab('tips')}>Tips</button>
          <button role="tab" aria-selected={tab === 'bud'} onClick={() => setTab('bud')}>Budrunden</button>
          {play && <button role="tab" aria-selected={tab === 'spill'} onClick={() => setTab('spill')}>{theirs ? 'Motspillet' : 'Spilleføringen'}</button>}
        </div>
        <div className="pc">
          {tab === 'tips' && (
            <>
              <ul>
                {play && c && theirs && <DefenceResult play={play} level={level} call={c.call} doubled={c.doubled} analysis={analysis} errors={realErrors.length} />}
                {play && c && !theirs && (
                  <li>
                    <b>
                      <BidText call={c.call} />{doubledText(c.doubled)} av {SEAT_NAME[c.declarer]}: {made} stikk –{' '}
                      {made >= level + 6 ? `kontrakten står${made > level + 6 ? ` med ${made - level - 6} overstikk` : ''}` : `${level + 6 - made} bet`}.
                    </b>{' '}
                    {analysis
                      ? made > analysis.start
                        ? `Med beste motspill hadde dere fått ${analysis.start}, så motspillet hjalp dere.${realErrors.length ? ' Du kunne likevel tatt flere – se forslaget under.' : ''}`
                        : made === analysis.start && realErrors.length
                          ? `Det er like mange som er mulig med beste spill fra alle (${analysis.start}). Du gjorde noen feil, men motspillet ga dem tilbake.`
                          : made < analysis.start
                            ? `Med beste spill kunne dere tatt ${analysis.start} stikk.`
                            : `Det er like mange som er mulig med beste spill fra alle (${analysis.start}).`
                      : 'Analyserer spillet …'}
                  </li>
                )}
                {theirs && c && best && (evs.length > 0 || !play) && <Theirs call={c.call} doubled={c.doubled} declarer={c.declarer} best={best} />}
                {c && !theirs && (play || evs.length > 0) && <li><b>Planen:</b> {planSummary(deal, trump, c.declarer, level)}</li>}
                {play && analysis && (
                  analysis.safer === undefined ? (
                    <li className="why">{theirs ? 'Leter etter bedre motspill …' : 'Leter etter sikrere spill …'}</li>
                  ) : analysis.safer.filter((x) => !realErrors.some((n) => n.index === x.index)).length === 0 ? (
                    realErrors.length === 0 && <li>{theirs ? 'Vi fant ingen kort som klart ville gitt dere flere stikk. Bra motspill!' : 'Vi fant ingen spilleføring som ga flere stikk uansett fordeling. Bra spilt!'}</li>
                  ) : (
                    analysis.safer
                      .filter((x) => !realErrors.some((n) => n.index === x.index))
                      .sort((a, b) => Number(b.guaranteed) - Number(a.guaranteed) || b.gain - a.gain)
                      .slice(0, 2)
                      .map((x) => <li key={`s${x.index}`}><b>Stikk {Math.floor(x.index / 4) + 1}:</b> {explainSafer(x, theirs)}</li>)
                  )
                )}
                {[...realErrors, ...nsNotes.filter((n) => unlucky(n) && !(theirs && n.index === 0))].slice(0, 3).map((n) => (
                  <li key={n.index}>
                    <b>Stikk {Math.floor(n.index / 4) + 1}:</b> {explainNote(play!, n, analysis?.notes)}
                    {n.lines && !unlucky(n) && <Suggestion play={play!} note={n} max={4} />}
                  </li>
                ))}
                {play && theirs && <Signals play={play} />}
                {misses.map((m) => (
                  <li key={m.i}>
                    <b>Du meldte <BidText call={m.call} />, systemet anbefaler <BidText call={m.recommended.call} />.</b> {m.text.replace(/^Systemet anbefaler [^.]*\. /, '')}
                  </li>
                ))}
                {misses.length === 0 && evs.length > 0 && <li>Alle budene dine stemte med systemet. Bra!</li>}
                {best?.best && c && !theirs && (() => {
                  const bb = best.best!;
                  const dd = best.results.find((r) => r.strain === trump)?.tricks ?? 0;
                  const need = level + 6;
                  const ours = contractScore(trump, level, dd, c.doubled);
                  const hp = handInfo(deal.N).hp + handInfo(deal.S).hp;
                  const isGame = (trump === 'N' && level >= 3) || ((trump === 'H' || trump === 'S') && level >= 4) || level >= 5;
                  const pts = (n: number) => (n >= 0 ? `${n} poeng` : `${n}`);
                  if (c.call === bb.call)
                    return <li><b>Med alle kortene synlige</b> er <BidText call={c.call} /> den kontrakten som gir mest ({bb.tricks} stikk, {pts(bb.score)}). Dere havnet riktig!</li>;
                  return (
                    <li>
                      <b>Med alle kortene synlige</b> (perfekt spill fra alle):{' '}
                      <BidText call={c.call} /> gir {dd} stikk ({dd >= need ? pts(ours) : `${need - dd} bet, ${ours}`}), mens{' '}
                      <BidText call={bb.call} /> gir {bb.tricks} stikk ({pts(bb.score)}).
                      {dd < need && isGame && hp >= 25 && (
                        <> Men ved bordet ser ingen alle kortene. <BidText call={c.call} /> gir {contractScore(trump, level, need, c.doubled)} poeng når den står, og med {hp} hp sammen er det riktig å melde utgang – den beites bare med perfekt motspill.</>
                      )}
                      {dd < need && !(isGame && hp >= 25) && <> Kontrakten var litt for høy for disse kortene.</>}
                      {(() => {
                        if (dd < need) return null;
                        const gain = bb.score - ours;
                        const tenth = odds ? Math.round((odds.made / odds.n) * 10) : 0;
                        const freq = !odds ? ''
                          : odds.made === odds.n ? 'alle'
                          : tenth >= 10 ? 'nesten alle'
                          : tenth === 0 ? 'under 1 av 10'
                          : `ca. ${tenth} av 10`;
                        const luck = odds?.key ? <> Her sto den fordi {honourName(odds.key.card)} satt hos {SEAT_NAME[odds.key.seat]}.</> : <> Her sto den fordi motspillernes kort satt gunstig.</>;
                        // Hvorfor er en grandkontrakt vanskelig å melde? En kort farge hos en av dere skjuler om fargen er stoppet.
                        const hard = (() => {
                          if (bb.call.slice(1) !== 'N') return '';
                          for (const seat of ['N', 'S'] as const) {
                            for (const su of SUITS_DESC) {
                              const n = deal[seat].filter((x) => x.suit === su).length;
                              if (n <= 1) return `${SEAT_NAME[seat]} har ${n === 0 ? 'renons' : 'singel'} i ${SUIT_NAME[su]}, så dere vet ikke om ${SUIT_NAME[su]}en er stoppet`;
                            }
                          }
                          return '';
                        })();
                        const oddsText = (normal: string) =>
                          !odds ? <> Regner ut hvor ofte <BidText call={bb.call} /> står …</>
                          : odds.made / odds.n >= 0.6 ? <> <BidText call={bb.call} /> står i {freq} fordelinger av motspillernes kort, fordi kortene deres passer godt sammen. Men med bare {hp} hp er den vanskelig å finne{hard ? <>: {hard}</> : ''}. Dere meldte ikke feil.</>
                          : odds.made / odds.n >= 0.45 ? <> <BidText call={bb.call} /> står i {freq} fordelinger av motspillernes kort – en grensesak med {hp} hp.{luck}</>
                          : <> Med {hp} hp sammen er {normal} det normale, så dere havnet riktig. <BidText call={bb.call} /> står bare i {freq} fordelinger av motspillernes kort.{luck}</>;
                        if (bb.call[0] >= '6' && level < 6) {
                          if (hp >= 33) return <> Dere hadde nok til slem: {hp} hp sammen (33 er en vanlig grense for lilleslem). Her var det mye å hente – {gain} poeng.</>;
                          if (hp >= 30) return <> Slem var mulig med {hp} hp fordi dere hadde god tilpass og fordeling. Det er vanskelig å melde, men verdt å undersøke når dere har en felles farge og en kort farge.</>;
                          return oddsText('utgang');
                        }
                        if (!isGame && bb.score >= 300) {
                          if (hp >= 25) return <> Dere hadde nok til utgang: {hp} hp sammen. Delkontrakt gir mye mindre enn utgang.</>;
                          return oddsText('delkontrakt');
                        }
                        return <> Begge står – forskjellen er bare poengene.</>;
                      })()}
                    </li>
                  );
                })()}
              </ul>
              <div className="acts">
                {c && !play && <button className="btn brass" onClick={onPlay}>{theirs ? 'Spill motspill' : 'Spill kortene'}</button>}
                <button className={`btn${c && !play ? '' : ' brass'}`} onClick={onNew}>Ny hånd</button>
                <button className="btn ghost" onClick={onReplay}>Prøv samme hånd igjen</button>
                <button className="btn ghost" onClick={onShare}>Del spillet</button>
              </div>
              {shareMsg && <p className="why" style={{ marginTop: 8 }}>{shareMsg}</p>}
            </>
          )}
          {tab === 'bud' &&
            auction.calls.map((call, i) => {
              const seat = seatAt(auction, i);
              const ev = evaluations[i];
              const e = explainCall(auction, i);
              return (
                <div className="ln" key={i}>
                  <span className="bb">{seat === 'E' ? 'Ø' : seat === 'W' ? 'V' : seat} <BidText call={call} /></span>
                  <div>
                    {ev && <span className={`tag ${ev.verdict}`}>{VERDICT[ev.verdict]}</span>}
                    {e.meaning}
                    {e.detail && e.system && <p>{e.detail}</p>}
                    {ev && ev.verdict !== 'ok' && <p>{ev.text}</p>}
                    {seat === 'S' && <button className="linkish small" onClick={() => onRewind(i)}>Meld på nytt herfra</button>}
                  </div>
                </div>
              );
            })}
          {tab === 'bud' && evs.some((e) => e.verdict !== 'ok') && (() => {
            const rec = recommendedAuction(session);
            const rc = contract(rec);
            const dd = rc && best ? (rc.declarer === 'E' || rc.declarer === 'W' ? best.theirs : best.results).find((r) => r.strain === strainOf(rc.call))?.tricks : undefined;
            const need = rc ? levelOf(rc.call) + 6 : 0;
            return (
              <div className="recauc">
                <p className="mean" style={{ margin: '12px 0 4px' }}>Anbefalt budrunde (systemets bud også for deg)</p>
                <div className="minigrid">
                  {(['W', 'N', 'E', 'S'] as Seat[]).map((x) => <span key={x} className="h">{x === 'E' ? 'Ø' : x === 'W' ? 'V' : x}</span>)}
                  {Array.from({ length: (['W', 'N', 'E', 'S'] as Seat[]).indexOf(rec.dealer) }, (_, k) => <span key={`e${k}`} />)}
                  {rec.calls.map((x, k) => <span key={k} className={seatAt(rec, k) === 'S' ? 'you' : ''}><BidText call={x} /></span>)}
                </div>
                <p className="why" style={{ marginTop: 6 }}>
                  {rc ? <>Budrunden ender i <BidText call={rc.call} />{doubledText(rc.doubled)} av {SEAT_NAME[rc.declarer]}{dd !== undefined && <> – med beste spill {dd} stikk, {dd >= need ? 'kontrakten står' : `${need - dd} bet`}</>}.</> : 'Alle passer.'}
                </p>
              </div>
            );
          })()}
          {tab === 'spill' && play && (
            <>
              <p className="why" style={{ marginTop: 0 }}>{theirs
                ? 'Analysen regner med at alle spiller perfekt. Rødt: kortet ditt kostet et stikk. Rød kant: det ville kostet, men spillefører ga stikket tilbake. Grått: rimelig, men uflaks med fordelingen. Prikket: makker kostet et stikk. Blått: det fantes et bedre kort. Gult: spillefører ga dere et stikk.'
                : 'Analysen regner med at alle spiller perfekt. Rødt: kortet kostet et stikk. Rød kant: det ville kostet, men motspillet ga stikket tilbake. Grått: rimelig spill, men uflaks med fordelingen. Blått: det fantes et sikrere spill. Gult: motspillet ga dere et stikk.'}</p>
              <div className="tl">
                {tricks.map((tr, i) => {
                  const notes = costIdx(i);
                  const mine = notes.filter((n) => isMine(play, n.seat));
                  const all = analysis?.notes ?? [];
                  const cls = mine.length
                    ? mine.every(unlucky) ? 'unlucky' : mine.every((n) => recoveredBy(n, all) || unlucky(n)) ? 'cost recovered' : 'cost'
                    : analysis?.safer?.some((x) => Math.floor(x.index / 4) === i) ? 'safer'
                    : notes.some((n) => n.seat === 'E' || n.seat === 'W') ? 'gift' : notes.length ? 'partner' : tr.winner === 'N' || tr.winner === 'S' ? 'ns' : '';
                  return (
                    <button key={i} className={cls} aria-pressed={i === sel} onClick={() => setSel(i)} aria-label={`Stikk ${i + 1}`}>{i + 1}</button>
                  );
                })}
              </div>
              {tricks[sel] && (
                <>
                  <b>Stikk {sel + 1}</b> – {SEAT_NAME[tricks[sel].cards[0].seat]} spilte ut, {SEAT_NAME[tricks[sel].winner]} vant.
                  {!analysis && <p className="why">Analyserer …</p>}
                  {costIdx(sel).map((n) => (
                    <div key={n.index}>
                      <p style={{ margin: '6px 0 0' }}>{explainNote(play, n, analysis?.notes)}</p>
                      {n.lines && <Suggestion play={play} note={n} />}
                      {isMine(play, n.seat) && <Why play={play} note={n} />}
                    </div>
                  ))}
                  {analysis?.safer?.filter((x) => Math.floor(x.index / 4) === sel).map((x) => (
                    <p key={`s${x.index}`} style={{ margin: '6px 0 0' }}>{explainSafer(x, theirs)}</p>
                  ))}
                  {analysis && costIdx(sel).length === 0 && !analysis.safer?.some((x) => Math.floor(x.index / 4) === sel) && <p className="why" style={{ marginTop: 6 }}>Ingen stikk gikk tapt i dette stikket.</p>}
                </>
              )}
              {best && (
                <>
                  <p style={{ margin: '14px 0 0', fontWeight: 700 }}>Stikk med beste spill (Nord/Syd som spillefører)</p>
                  <table className="ddt">
                    <thead><tr>{best.results.map((r) => <th key={r.strain}>{r.strain === 'N' ? 'NT' : SUIT_SYMBOL[r.strain]}</th>)}</tr></thead>
                    <tbody><tr>{best.results.map((r) => <td key={r.strain} className={best.best && r.strain === strainOf(best.best.call) ? 'best' : ''}>{r.tricks}</td>)}</tr></tbody>
                  </table>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}

