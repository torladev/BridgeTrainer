import { useEffect, useState } from 'react';
import { type Card, type Seat, SEAT_NAME } from '../engine/cards';
import { type PlayState, dummyOf, isOver, legalCards, nsTricks, toPlay, tricks } from '../play/game';
import { type DefenderLevel, defenderCard } from '../play/defense';
import { bestCards } from '../play/analysis';
import { CardTable } from './CardTable';
import { Scoreboard } from './Scoreboard';
import { TableInfo } from './TableInfo';
import type { Auction } from '../engine/auction';
import { BidText } from './Bid';

interface Props {
  initial: PlayState;
  help: boolean;
  contractCall: string;
  onDone: (p: PlayState) => void;
  zoom: boolean;
  auction?: Auction;
  defenders: DefenderLevel;
}

/** Spillebordet: du spiller både spilleførers og blindemanns kort, robotene spiller motspill. */
export function PlayView({ initial, help, contractCall, onDone, zoom, auction, defenders }: Props) {
  const [p, setP] = useState<PlayState>(initial);
  const [collected, setCollected] = useState(0);
  const [hint, setHint] = useState<Card[]>([]);
  const [auto, setAuto] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const t = tricks(p);
  const completed = t.completed.length;
  const waiting = completed > collected; // stikket vises før det samles inn
  const over = isOver(p);
  const seat = toPlay(p);
  const userTurn = !over && !waiting && (seat === 'N' || seat === 'S');
  const legal = userTurn ? legalCards(p, seat) : [];
  const declarer = p.declarer;
  const dummy = dummyOf(p);

  const play = (s: Seat, card: Card) => {
    setHint([]);
    setP((old) => ({ ...old, plays: [...old.plays, { seat: s, card }] }));
  };

  // Angre: ta tilbake ditt siste kort (og robotenes kort etter det)
  const lastMine = (() => {
    for (let i = p.plays.length - 1; i >= 0; i--) if (p.plays[i].seat === 'N' || p.plays[i].seat === 'S') return i;
    return -1;
  })();
  const undo = () => {
    if (lastMine < 0) return;
    const back = { ...p, plays: p.plays.slice(0, lastMine) };
    setP(back);
    setCollected(tricks(back).completed.length);
    setHint([]);
    setAuto(false);
  };

  // Samle inn stikket etter en kort pause. Når appen spiller for deg, venter den på at du trykker.
  useEffect(() => {
    if (!waiting || auto) return;
    const id = setTimeout(() => setCollected(completed), 1000);
    return () => clearTimeout(id);
  }, [waiting, completed, auto]);
  const nextTrick = () => { if (waiting) setCollected(completed); };

  // Robotene spiller, og «spill resten» bruker beste kort
  useEffect(() => {
    if (over || waiting) return;
    if (seat === 'E' || seat === 'W') {
      let live = true;
      const started = Date.now();
      defenderCard(p, seat, defenders).then((card) => {
        const wait = Math.max(0, 650 - (Date.now() - started));
        setTimeout(() => live && play(seat, card), wait);
      });
      return () => { live = false; };
    }
    if (auto) {
      let live = true;
      bestCards(p).then((cs) => live && setTimeout(() => live && play(seat, cs[0]), 650));
      return () => { live = false; };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p, waiting, auto]);

  const ns = nsTricks(p);
  const ew = completed - ns;
  const level = Number(contractCall[0]);
  const need = level + 6;
  const status = auto && waiting
    ? 'Trykk på bordet for neste stikk'
    : over
    ? ns >= need
      ? `Ferdig: ${ns} stikk – kontrakten står${ns > need ? ` med ${ns - need} overstikk` : ''}.`
      : `Ferdig: ${ns} stikk – ${need - ns} bet.`
    : userTurn
      ? `Din tur: spill fra ${SEAT_NAME[seat]}${seat === dummy ? ' (blindemann)' : ''}`
      : `${SEAT_NAME[seat]} tenker …`;

  return (
    <section className="view" id="v-play">
      <CardTable zoom={zoom} turn={over || waiting ? null : seat} p={p} collected={collected} active={userTurn ? seat : null} legal={legal} hint={hint} faceUp={['N', 'S']} onPlay={play} onTap={auto && waiting ? nextTrick : undefined}>
        {showInfo && <div className="sheet" style={{ bottom: 'calc(var(--ch) + 40px)' }}><TableInfo auction={auction} p={p} onClose={() => setShowInfo(false)} /></div>}
      </CardTable>
      <div className="playbar">
        <div className="pinfo">
          <span className="pcontract"><BidText call={contractCall} /> {SEAT_NAME[declarer]}</span>
          <Scoreboard ns={ns} ew={ew} need={need} />
        </div>
        <p className="pstatus">{status}</p>
        <div className="acts">
          {over && !waiting ? (
            <button className="btn brass" onClick={() => onDone(p)}>Se gjennomgang</button>
          ) : null}
          <button className="btn ghost" onClick={() => setShowInfo((v) => !v)}>{showInfo ? 'Skjul bud og stikk' : 'Bud og stikk'}</button>
          {!(over && !waiting) && <button className="btn ghost" disabled={lastMine < 0} onClick={undo} aria-label="Angre siste kort">↶ Angre</button>}
          {over && !waiting ? null : auto ? (
            <>
              <button className="btn brass" disabled={!waiting} onClick={nextTrick}>Neste stikk</button>
              <button className="btn ghost" onClick={() => { setAuto(false); nextTrick(); }}>Spill selv</button>
            </>
          ) : (
            <>
              {help && <button className="btn ghost" disabled={!userTurn} onClick={() => bestCards(p).then(setHint)}>Hint</button>}
              <button className="btn ghost" onClick={() => setAuto(true)}>Spill resten for meg</button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
