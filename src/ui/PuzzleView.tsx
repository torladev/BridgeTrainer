import { useEffect, useState } from 'react';
import { type Card, type Seat, SEAT_NAME } from '../engine/cards';
import { type PlayState, isOver, legalCards, nsTricks, toPlay, tricks } from '../play/game';
import { bestCards, cardText, ddTotal } from '../play/analysis';
import { parseDealPbn } from '../play/pbnExport';
import { type Puzzle, puzzleTrump } from '../content/puzzles';
import { CardTable } from './CardTable';
import { Scoreboard } from './Scoreboard';
import { TableInfo } from './TableInfo';
import { BidText } from './Bid';

type Phase = 'intro' | 'play' | 'checking' | 'failed' | 'solved' | 'down';

interface Props {
  puzzle: Puzzle;
  onSolved: (id: string, clean: boolean) => void;
  onBack: () => void;
  onNext: (() => void) | null;
  zoom: boolean;
  /** Nummeret oppgaven har i listen. */
  number: number;
  /** Si fra med en gang når et kort lar motspillet beite (ellers etter at oppgaven er spilt ferdig). */
  instant: boolean;
}

/** En spilleføringsoppgave: motspillet spiller perfekt, og DDS sjekker hvert kort du spiller. */
export function PuzzleView({ puzzle, onSolved, onBack, onNext, zoom, instant, number }: Props) {
  const start = (): PlayState => ({
    deal: parseDealPbn(puzzle.deal),
    trump: puzzleTrump(puzzle),
    declarer: puzzle.declarer,
    plays: [{ seat: 'W', card: puzzle.lead }],
  });
  const [p, setP] = useState<PlayState>(start);
  const [phase, setPhase] = useState<Phase>('intro');
  const [collected, setCollected] = useState(0);
  const [showHint, setShowHint] = useState(false);
  const [hintCards, setHintCards] = useState<Card[]>([]);
  const [showSolution, setShowSolution] = useState(false);
  const [assisted, setAssisted] = useState(false);
  const [auto, setAuto] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [lastGood, setLastGood] = useState<PlayState | null>(null);
  /** Første kort som lot motspillet beite (når vi ikke sier fra med en gang). */
  const [firstFail, setFirstFail] = useState<{ index: number; card: Card } | null>(null);

  const need = Number(puzzle.contract[0]) + 6;
  const t = tricks(p);
  const completed = t.completed.length;
  const waiting = completed > collected;
  const seat = toPlay(p);
  const ns = nsTricks(p);
  const userTurn = phase === 'play' && !waiting && !isOver(p) && (seat === 'N' || seat === 'S') && !auto;
  const legal = userTurn ? legalCards(p, seat) : [];

  useEffect(() => {
    if (!waiting || auto) return;
    const id = setTimeout(() => setCollected(completed), 900);
    return () => clearTimeout(id);
  }, [waiting, completed, auto]);
  const nextTrick = () => { if (waiting) setCollected(completed); };

  // Kontrakten er sikret når dere har tatt nok stikk
  useEffect(() => {
    if (phase === 'play' && ns >= need && !waiting) {
      setPhase('solved');
      onSolved(puzzle.id, !assisted);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ns, waiting, phase]);

  // Uten beskjed underveis: når motspillet har tatt for mange stikk, er oppgaven ferdig
  useEffect(() => {
    if (!instant && phase === 'play' && !waiting && completed - ns > 13 - need) setPhase('down');
  }, [instant, phase, waiting, completed, ns, need]);

  // Motspillet spiller perfekt (og «spill resten» spiller beste kort for deg)
  useEffect(() => {
    if (phase !== 'play' || waiting || isOver(p)) return;
    const robot = seat === 'E' || seat === 'W';
    if (!robot && !auto) return;
    let live = true;
    bestCards(p).then((cs) => {
      if (!live) return;
      setTimeout(() => live && setP((old) => ({ ...old, plays: [...old.plays, { seat, card: cs[cs.length - 1] }] })), 600);
    });
    return () => { live = false; };
  }, [p, phase, waiting, seat, auto]);

  const play = async (s: Seat, card: Card) => {
    const before = p;
    const next = { ...p, plays: [...p.plays, { seat: s, card }] };
    setP(next);
    setShowHint(false);
    setHintCards([]);
    if (!instant) {
      // Sjekk i bakgrunnen og husk det første kortet som lot motspillet beite – men si ingenting ennå
      const index = next.plays.length - 1;
      ddTotal(next).then((total) => {
        if (total < need) setFirstFail((f) => f ?? { index, card });
      });
      return;
    }
    setPhase('checking');
    const total = await ddTotal(next);
    if (total < need) {
      setLastGood(before);
      setPhase('failed');
    } else setPhase('play');
  };

  const undo = () => {
    if (!lastGood) return;
    setP(lastGood);
    setCollected(tricks(lastGood).completed.length);
    setPhase('play');
  };
  // Angre feiltrykk: ta tilbake ditt siste kort (og motspillernes kort etter det)
  const lastMine = (() => {
    for (let i = p.plays.length - 1; i >= 1; i--) if (p.plays[i].seat === 'N' || p.plays[i].seat === 'S') return i;
    return -1;
  })();
  const undoLast = () => {
    if (lastMine < 0) return;
    const back = { ...p, plays: p.plays.slice(0, lastMine) };
    setP(back);
    setCollected(tricks(back).completed.length);
    setHintCards([]);
    setAuto(false);
    setFirstFail((f) => (f && f.index >= lastMine ? null : f));
    setPhase('play');
  };
  const restart = () => {
    setP(start());
    setCollected(0);
    setPhase('play');
    setAuto(false);
    setFirstFail(null);
  };
  const retryFromMistake = () => {
    if (!firstFail) return;
    const back = { ...p, plays: p.plays.slice(0, firstFail.index) };
    setP(back);
    setCollected(tricks(back).completed.length);
    setFirstFail(null);
    setAuto(false);
    setPhase('play');
  };

  const sheet = () => {
    if (phase === 'intro')
      return (
        <div className="lift">
          <div className="bigc"><BidText call={puzzle.contract} /></div>
          <div>
            <p className="mean">Oppgave {number}</p>
            <p className="why plain">{puzzle.intro}</p>
            <p className="why">
              {instant
                ? 'Motspillerne spiller perfekt. Hvis et kort gjør at kontrakten kan beites, får du beskjed med en gang.'
                : 'Motspillerne spiller perfekt. Spill oppgaven ferdig – etterpå får du vite om kontrakten sto, og hvor det eventuelt gikk galt.'}
            </p>
            <div className="acts"><button className="btn brass" onClick={() => setPhase('play')}>Start</button></div>
          </div>
        </div>
      );
    if (phase === 'failed')
      return (
        <div className="lift">
          <div className="bigc" style={{ background: 'var(--bad)', color: '#fff' }}>✗</div>
          <div>
            <p className="mean">Nå kan kontrakten beites</p>
            <p className="why plain">{cardText(p.plays[p.plays.length - 1].card)} gjør at motspillet kan beite kontrakten med perfekt spill. Ta kortet tilbake og prøv noe annet.</p>
            <div className="acts">
              <button className="btn brass" onClick={undo}>Ta tilbake</button>
              <button className="btn ghost" onClick={() => { setShowSolution(true); setAssisted(true); }}>Vis løsningen</button>
            </div>
            {showSolution && <p className="why plain" style={{ marginTop: 10 }}><b>Teknikk: {puzzle.technique} – {puzzle.title}.</b> {puzzle.solution}</p>}
          </div>
        </div>
      );
    if (phase === 'down')
      return (
        <div className="lift">
          <div className="bigc" style={{ background: 'var(--bad)', color: '#fff' }}>✗</div>
          <div>
            <p className="mean">Kontrakten gikk bet</p>
            <p className="why plain">
              {firstFail
                ? `Feilen kom i stikk ${Math.floor(firstFail.index / 4) + 1}: ${cardText(firstFail.card)} gjorde at motspillet kunne beite kontrakten med perfekt spill.`
                : 'Finner kortet der det gikk galt …'}
            </p>
            <div className="acts">
              {firstFail && <button className="btn brass" onClick={retryFromMistake}>Prøv igjen fra stikk {Math.floor(firstFail.index / 4) + 1}</button>}
              <button className="btn ghost" onClick={restart}>Start på nytt</button>
              <button className="btn ghost" onClick={() => { setShowSolution(true); setAssisted(true); }}>Vis løsningen</button>
            </div>
            {showSolution && <p className="why plain" style={{ marginTop: 10 }}><b>Teknikk: {puzzle.technique} – {puzzle.title}.</b> {puzzle.solution}</p>}
          </div>
        </div>
      );
    if (phase === 'solved')
      return (
        <div className="lift">
          <div className="bigc" style={{ background: 'var(--ok)', color: '#fff' }}>✓</div>
          <div>
            <p className="mean">{assisted ? 'Kontrakten står – med litt hjelp' : 'Løst! Kontrakten står.'}</p>
            <p className="why plain"><b>Teknikk: {puzzle.technique} – {puzzle.title}.</b> {puzzle.solution}</p>
            <div className="acts">
              {onNext && <button className="btn brass" onClick={onNext}>Neste oppgave</button>}
              <button className="btn ghost" onClick={restart}>Prøv igjen</button>
              <button className="btn ghost" onClick={onBack}>Alle oppgaver</button>
            </div>
          </div>
        </div>
      );
    if (showSolution)
      return (
        <div className="lift">
          <div className="bigc f">?</div>
          <div>
            <p className="mean">Løsning – {puzzle.title}</p>
            <p className="why plain"><b>Teknikk: {puzzle.technique}.</b> {puzzle.solution}</p>
            <div className="acts"><button className="btn ghost" onClick={() => setShowSolution(false)}>Lukk</button></div>
          </div>
        </div>
      );
    if (showHint)
      return (
        <div className="lift">
          <div className="bigc f">?</div>
          <div>
            <p className="mean">Hint</p>
            <p className="why plain">{puzzle.hint}</p>
            <div className="acts">
              <button className="btn ghost" onClick={() => { setAssisted(true); bestCards(p).then(setHintCards); setShowHint(false); }}>Vis beste kort</button>
              <button className="btn ghost" onClick={() => setShowHint(false)}>Lukk</button>
            </div>
          </div>
        </div>
      );
    return null;
  };

  return (
    <section className="view" id="v-play">
      <CardTable zoom={zoom} turn={phase === 'play' && !waiting && !isOver(p) ? seat : null} p={p} collected={collected} active={userTurn ? seat : null} legal={legal} hint={hintCards} faceUp={['N', 'S']} onPlay={play} onTap={auto && waiting ? nextTrick : undefined}>
        <div className="sheet" style={{ bottom: 'calc(var(--ch) + 40px)' }}>{showInfo && phase === 'play' ? <TableInfo p={p} onClose={() => setShowInfo(false)} /> : sheet()}</div>
      </CardTable>
      <div className="playbar">
        <div className="pinfo">
          <span className="pcontract"><BidText call={puzzle.contract} /> {SEAT_NAME[puzzle.declarer]}</span>
          <Scoreboard ns={ns} ew={t.completed.length - ns} need={need} />
        </div>
        <p className="pstatus">
          {auto && waiting && phase === 'play' ? 'Trykk på bordet for neste stikk' : phase === 'checking' ? 'Sjekker …' : userTurn ? `Din tur: spill fra ${SEAT_NAME[seat]}${seat === 'N' ? ' (blindemann)' : ''}` : phase === 'play' ? `${SEAT_NAME[seat]} tenker …` : `Oppgave ${number}`}
        </p>
        <div className="acts">
          <button className="btn ghost" disabled={phase !== 'play'} onClick={() => setShowHint(true)}>Hint</button>
          <button className="btn ghost" disabled={phase !== 'play'} onClick={() => setShowInfo((v) => !v)}>Siste stikk</button>
          <button className="btn ghost" disabled={phase !== 'play' || lastMine < 0} onClick={undoLast} aria-label="Angre siste kort">↶ Angre</button>
          <button className="btn ghost" disabled={phase !== 'play'} onClick={() => { setShowSolution(true); setAssisted(true); }}>Løsning</button>
          {auto ? (
            <>
              <button className="btn brass" disabled={!waiting} onClick={nextTrick}>Neste stikk</button>
              <button className="btn ghost" onClick={() => { setAuto(false); nextTrick(); }}>Spill selv</button>
            </>
          ) : (
            <button className="btn ghost" disabled={phase !== 'play'} onClick={() => { setAuto(true); setAssisted(true); }}>Spill resten</button>
          )}
        </div>
      </div>
    </section>
  );
}
