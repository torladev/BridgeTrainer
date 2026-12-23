import { useEffect, useState } from 'react';
import { type Card, type Seat, SEAT_NAME } from '../engine/cards';
import { type PlayState, defending, dummyOf, isMine, isOver, legalCards, nsTricks, playOutRest, restStands, toPlay, tricks } from '../play/game';
import { readAt, signalAt, signalChoice, signalText } from '../play/signals';
import { type DefenderLevel, defenceHint, robotPlay } from '../play/defense';
import { bestCards, cardText, checkClaim } from '../play/analysis';
import { CardTable } from './CardTable';
import { Scoreboard } from './Scoreboard';
import { TableInfo } from './TableInfo';
import type { Auction } from '../engine/auction';
import { BidText, doubledText } from './Bid';

interface Props {
  initial: PlayState;
  help: boolean;
  contractCall: string;
  doubled?: '' | 'X' | 'XX';
  onDone: (p: PlayState) => void;
  /** Kalles for hvert kort, så spillet kan fortsette der det var. */
  onProgress: (p: PlayState) => void;
  zoom: boolean;
  auction?: Auction;
  defenders: DefenderLevel;
}

/** Spillebordet. Har dere kontrakten, spiller du både spilleførers og blindemanns kort. I motspill spiller du bare
 *  Syd, med makker som robot og blindemann åpen etter utspillet. */
export function PlayView({ initial, help, contractCall, doubled = '', onDone, onProgress, zoom, auction, defenders }: Props) {
  const [p, setP] = useState<PlayState>(initial);
  const [collected, setCollected] = useState(() => tricks(initial).completed.length);
  const [hint, setHint] = useState<Card[]>([]);
  const [auto, setAuto] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [claim, setClaim] = useState<null | { checking?: number; msg?: string }>(null);
  const [claimed, setClaimed] = useState<string | null>(null);
  useEffect(() => {
    onProgress(p);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p]);
  const t = tricks(p);
  const completed = t.completed.length;
  const waiting = completed > collected; // stikket vises før det samles inn
  const over = isOver(p);
  const seat = toPlay(p);
  const standing = !over && !waiting && !auto && !claim && restStands(p);
  const nsLeads = t.leader === 'N' || t.leader === 'S';
  const userTurn = !over && !waiting && !standing && isMine(p, seat);
  const legal = userTurn ? legalCards(p, seat) : [];
  const declarer = p.declarer;
  const dummy = dummyOf(p);
  const def = defending(p);

  const play = (s: Seat, card: Card) => {
    setHint([]);
    setP((old) => ({ ...old, plays: [...old.plays, { seat: s, card }] }));
  };

  // Makkers markering i stikket som ligger på bordet
  const signalNote = (() => {
    if (!def || !help) return undefined;
    for (let i = collected * 4; i < p.plays.length; i++) {
      const s = p.plays[i].seat === 'N' ? signalAt(p, i) : null;
      if (s) return signalText(s);
    }
    return undefined;
  })();

  // Hva makker leser av småkortet du nettopp la
  const readNote = (() => {
    if (!def || !help) return undefined;
    const i = p.plays.length - 1;
    for (let k = i; k >= collected * 4; k--) {
      const s = p.plays[k].seat === 'S' ? readAt(p, k) : null;
      if (s) return `Makker leser ${cardText(s.card)}: ${{ fortsett: 'fortsett', bytt: 'bytt farge', partall: 'partall', oddetall: 'oddetall' }[s.kind]}`;
    }
    return undefined;
  })();
  const choice = def && help && userTurn ? signalChoice(p, 'S') : null;

  // Angre: ta tilbake ditt siste kort (og robotenes kort etter det)
  const lastMine = (() => {
    for (let i = p.plays.length - 1; i >= 0; i--) if (isMine(p, p.plays[i].seat)) return i;
    return -1;
  })();
  const undo = () => {
    if (lastMine < 0) return;
    setClaimed(null);
    const back = { ...p, plays: p.plays.slice(0, lastMine) };
    setP(back);
    setCollected(tricks(back).completed.length);
    setHint([]);
    setAuto(false);
  };

  // Samle inn stikket etter en kort pause. Når appen spiller for deg, venter den på at du trykker.
  useEffect(() => {
    if (!waiting || auto) return;
    const id = setTimeout(() => setCollected(completed), signalNote || readNote ? 2200 : def ? 1300 : 1000);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, completed, auto]);
  const nextTrick = () => { if (waiting) setCollected(completed); };

  // Krev stikk: godtas bare hvis det holder mot beste motspill og alle fordelinger av motspillernes kort
  const left = 13 - completed;
  const doClaim = async (k: number) => {
    setClaim({ checking: k });
    const r = await checkClaim(p, nsTricks(p) + k);
    if (!r.ok) { setClaim({ msg: 'Kravet ble ikke godtatt.' }); return; }
    const end = { ...p, plays: [...p.plays, ...r.plays] };
    setClaim(null);
    setHint([]);
    setP(end);
    setCollected(13);
    setClaimed(`Kravet er godtatt: ${k === left ? `alle de ${left}` : `${k} av de ${left}`} siste stikkene.`);
  };

  // Står resten uansett hva som spilles, får dere stikkene automatisk
  useEffect(() => {
    if (!standing) return;
    const id = setTimeout(() => {
      setHint([]);
      setP(playOutRest(p));
      setCollected(13);
      setClaimed(`Resten står uansett: ${nsLeads ? 'dere' : 'de'} får ${left === 1 ? 'det siste stikket' : `de ${left} siste stikkene`}.`);
    }, 900);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [standing, p]);

  // Robotene spiller, og «spill resten» bruker beste kort
  useEffect(() => {
    if (over || waiting) return;
    if (!isMine(p, seat)) {
      let live = true;
      const started = Date.now();
      robotPlay(p, seat, defenders).then((card) => {
        const wait = Math.max(0, 650 - (Date.now() - started));
        setTimeout(() => live && play(seat, card), wait);
      });
      return () => { live = false; };
    }
    if (auto) {
      let live = true;
      const next = def ? defenceHint(p) : bestCards(p).then((cs) => cs[0]);
      next.then((c) => live && setTimeout(() => live && play(seat, c), 650));
      return () => { live = false; };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p, waiting, auto]);

  const ns = nsTricks(p);
  const ew = completed - ns;
  const level = Number(contractCall[0]);
  const need = level + 6;
  const outcome = (total: number) => (total > need ? `+${total - need}` : total === need ? 'står' : `${need - total} bet`);
  const status = standing
    ? `Resten står uansett – ${nsLeads ? 'dere' : 'de'} får de siste stikkene …`
    : auto && waiting
    ? 'Trykk på bordet for neste stikk'
    : over && def
    ? `${claimed ? claimed + ' ' : ''}Ferdig: ${ew >= need ? `de tok ${ew} stikk, og kontrakten står` : `${need - ew} bet – dere beitet kontrakten`}.`
    : over
    ? ns >= need
      ? `${claimed ? claimed + ' ' : ''}Ferdig: ${ns} stikk – kontrakten står${ns > need ? ` med ${ns - need} overstikk` : ''}.`
      : `${claimed ? claimed + ' ' : ''}Ferdig: ${ns} stikk – ${need - ns} bet.`
    : userTurn
      ? def
        ? choice ? `Din tur. ${choice}` : p.plays.length ? 'Din tur' : 'Din tur: spill ut det første kortet'
        : `Din tur: spill fra ${SEAT_NAME[seat]}${seat === dummy ? ' (blindemann)' : ''}`
      : readNote ?? `${SEAT_NAME[seat === dummy ? declarer : seat]} tenker …`;

  return (
    <section className="view" id="v-play">
      <CardTable zoom={zoom} turn={over || waiting ? null : seat} p={p} collected={collected} active={userTurn && !claim ? seat : null} legal={claim ? [] : legal} hint={hint} note={signalNote} faceUp={!def ? ['N', 'S'] : p.plays.length ? ['S', dummy] : ['S']} onPlay={play} onTap={auto && waiting ? nextTrick : undefined}>
        {claim && (
          <div className="sheet claim" role="dialog" aria-label="Krev stikk" style={{ bottom: 'calc(var(--ch) + 40px)' }}>
            {claim.msg ? (
              <>
                <p style={{ margin: '0 0 10px' }}>{claim.msg}</p>
                <div className="acts"><button className="btn brass" onClick={() => setClaim(null)}>Spill videre</button></div>
              </>
            ) : claim.checking ? (
              <p style={{ margin: 0 }}>Sjekker om {claim.checking} stikk holder uansett hvordan Øst og Vest har kortene …</p>
            ) : (
              <>
                <div className="claim-head">
                  <b>Hvor mange av de {left} siste stikkene tar dere?</b>
                  <button className="x" aria-label="Avbryt" onClick={() => setClaim(null)}>✕</button>
                </div>
                <p style={{ margin: '4px 0 0', fontSize: 15 }}>Dere har {ns} stikk og trenger {need} for <BidText call={contractCall} />{ns >= need ? ' – kontrakten står allerede' : ` – ${need - ns} til`}.</p>
                <p className="why" style={{ margin: '4px 0 10px' }}>Godtas bare hvis det står uansett hvordan Øst og Vest har kortene.</p>
                <div className="claim-opts">
                  {Array.from({ length: left }, (_, i) => left - i).map((k) => (
                    <button key={k} className={`btn ${k === left ? 'brass' : 'ghost'}${ns + k >= need ? ' makes' : ' down'}`} onClick={() => doClaim(k)}>
                      <span>{k === left ? 'Alle' : k}</span>
                      <small>{outcome(ns + k)}</small>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
        {showInfo && <div className="sheet" style={{ bottom: 'calc(var(--ch) + 40px)' }}><TableInfo auction={auction} p={p} onClose={() => setShowInfo(false)} /></div>}
      </CardTable>
      <div className="playbar">
        <div className="pinfo">
          <span className="pcontract"><BidText call={contractCall} />{doubledText(doubled)} {SEAT_NAME[declarer]}</span>
          <Scoreboard ns={ns} ew={ew} need={need} defending={def} />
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
              {help && <button className="btn ghost" disabled={!userTurn} onClick={() => (def ? defenceHint(p).then((c) => [c]) : bestCards(p)).then(setHint)}>Hint</button>}
              {!def && <button className="btn ghost" disabled={!userTurn || !!claim} onClick={() => { setShowInfo(false); setClaim({}); }}>Krev stikk</button>}
              <button className="btn ghost" onClick={() => setAuto(true)}>Spill resten for meg</button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
