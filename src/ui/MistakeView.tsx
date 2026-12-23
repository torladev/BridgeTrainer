import { useMemo, useState } from 'react';
import { type Card, type Seat, SEAT_NAME } from '../engine/cards';
import { type Auction, type Call, contract } from '../engine/auction';
import { type Evaluation, evaluateCall, explainCall, explainCandidate, shownSoFar } from '../bidding/engine';
import { themeTitle } from '../bidding/practice';
import { type CardAverage, cardAverages, cardText } from '../play/analysis';
import { defending, dummyOf, isMine, legalCards, nsTricks, toPlay, tricks } from '../play/game';
import { parseDealPbn } from '../play/pbnExport';
import { sameCard } from '../play/pbn';
import { tableFor } from '../play/table';
import { type BidMistake, type Mistake, NEEDED, type PlayMistake } from './mistakes';
import { AuctionBox } from './AuctionBox';
import { BiddingBox } from './BiddingBox';
import { BidText, doubledText } from './Bid';
import { CardTable } from './CardTable';
import { Scoreboard } from './Scoreboard';
import { Table } from './Table';
import { TableInfo } from './TableInfo';

interface Props {
  /** Feilene i denne runden. Rekkefølgen er bestemt når runden begynner. */
  items: Mistake[];
  onAnswer: (id: string, ok: boolean) => void;
  onHome: () => void;
  onNewHand: () => void;
  zoom: boolean;
  showHp: boolean;
}

/** En runde med øving på feilene dine. Bommer du, kommer stillingen igjen til slutt i runden. */
export function MistakeView({ items: given, onAnswer, onHome, onNewHand, zoom, showHp }: Props) {
  const [items] = useState(given);
  const [queue, setQueue] = useState(items);
  const [at, setAt] = useState(0);
  const [first, setFirst] = useState<Record<string, boolean>>({}); // første svar på hver feil i runden
  const m = queue[at];
  if (!m) {
    const right = Object.values(first).filter(Boolean).length;
    const learned = items.filter((x) => first[x.id] && learns(x)).length;
    return (
      <section className="view" id="v-history">
        <div className="hh"><h1>{items.length ? 'Ferdig for nå' : 'Ingen feil å øve på nå'}</h1></div>
        {items.length > 0 && <p className="empty-h" style={{ margin: 0 }}>Du svarte riktig på {right} av {items.length} på første forsøk.{learned > 0 && ` ${learned === items.length ? 'Alle' : learned} er lært.`}{learned < items.length && ' De du bare har klart én gang, kommer tilbake en annen dag.'}</p>}
        <div className="acts">
          <button className="btn brass" onClick={onNewHand}>Del ut ny hånd</button>
          <button className="btn ghost" onClick={onHome}>Hjem</button>
        </div>
      </section>
    );
  }
  const answered = (ok: boolean) => {
    onAnswer(m.id, ok);
    setFirst((f) => (m.id in f ? f : { ...f, [m.id]: ok }));
    if (!ok) setQueue((q) => [...q, m]);
  };
  const props = { label: `Feil ${at + 1} av ${queue.length}`, after: afterText(m, !(m.id in first)), onAnswer: answered, onNext: () => setAt((i) => i + 1), last: at === queue.length - 1 };
  return m.kind === 'bid'
    ? <BidAgain key={at} m={m} showHp={showHp} {...props} />
    : <PlayAgain key={at} m={m} zoom={zoom} {...props} />;
}

/** Er feilen lært hvis du svarer riktig med en gang? */
const learns = (m: Mistake) => m.due <= Date.now() && m.streak + 1 >= NEEDED;

/** Hva som skjer med feilen når svaret er riktig. */
function afterText(m: Mistake, firstTry: boolean): string {
  if (!firstTry || m.due > Date.now()) return 'Den kommer tilbake en annen dag.';
  return learns(m) ? 'To riktige på rad – denne feilen er lært!' : 'Én gang til en annen dag, så er den lært.';
}

interface PartProps {
  label: string;
  after: string;
  onAnswer: (ok: boolean) => void;
  onNext: () => void;
  last: boolean;
}

function BidAgain({ m, showHp, label, after, onAnswer, onNext, last }: PartProps & { m: BidMistake; showHp: boolean }) {
  const deal = useMemo(() => parseDealPbn(m.deal), [m.deal]);
  const before: Auction = { dealer: m.dealer, calls: m.calls };
  const [selected, setSelected] = useState<Call | null>(null);
  const [info, setInfo] = useState<number | null>(null);
  const [res, setRes] = useState<Evaluation | null>(null);
  const auction: Auction = res ? { ...before, calls: [...m.calls, res.call] } : before;
  const next = <button className="btn brass" onClick={onNext}>{last ? 'Ferdig' : 'Neste'}</button>;

  const send = () => {
    if (!selected) return;
    const ev = evaluateCall(before, deal.S, selected);
    setRes(ev);
    setSelected(null);
    onAnswer(ev.verdict !== 'bad');
  };

  const sheet = () => {
    if (info !== null) {
      const e = explainCall(auction, info);
      return (
        <div className="lift">
          <div className="bigc f"><BidText call={auction.calls[info]} /></div>
          <div>
            <p className="mean">{e.meaning}</p>
            {e.detail && <p className="why">{e.detail}</p>}
            <div className="acts"><button className="btn ghost" onClick={() => setInfo(null)}>Lukk</button></div>
          </div>
        </div>
      );
    }
    if (res) {
      const ok = res.verdict !== 'bad';
      return (
        <div className="lift">
          <div className={`bigc${res.call === 'P' ? ' p' : ''}`}><BidText call={res.call} /></div>
          <div>
            <p className="mean"><span className={`tag ${res.verdict}`}>{{ ok: '✓ Riktig', warn: '! Akseptabelt', bad: '✗ Ikke helt' }[res.verdict]}</span></p>
            <p className="why plain">{res.text}</p>
            <p className="why">{res.call === m.made ? 'Du meldte det samme sist.' : <>Sist meldte du <BidText call={m.made} />.</>} {ok ? after : 'Du får prøve igjen til slutt i runden.'}</p>
            <div className="acts">{next}</div>
          </div>
        </div>
      );
    }
    if (selected) {
      const e = explainCandidate(before, selected);
      return (
        <div className="lift">
          <div className={`bigc${selected === 'P' ? ' p' : ''}`}><BidText call={selected} /></div>
          <div>
            <p className="mean">{e.meaning}</p>
            <p className="why">{e.detail ?? (e.system ? '' : 'Dette er et vurderingsbud – ingen fast avtale i systemet.')}</p>
            {shownSoFar(before, before.calls.length) && <p className="why shown">{shownSoFar(before, before.calls.length)}</p>}
            <div className="acts">
              <button className="btn brass" onClick={send}>Meld <BidText call={selected} /></button>
              <button className="btn ghost" onClick={() => setSelected(null)}>Angre</button>
            </div>
          </div>
        </div>
      );
    }
    return (
      <div className="lift info">
        <div className="infobody">
          <p className="mean">{label}: Hva melder du nå?</p>
          <p className="why" style={{ margin: 0 }}>Her meldte du feil sist, i «{themeTitle(m.theme)}». Trykk på budene for å se hva de betyr.</p>
        </div>
      </div>
    );
  };

  return (
    <section className="view" id="v-bid" aria-label="Øv på feilene dine: budgivning">
      <Table deal={deal} dealKey={m.id} showHp={showHp}>
        <AuctionBox auction={auction} animateFrom={999} baseDelay={0} evaluations={res ? { [m.calls.length]: res } : {}} onTap={(i) => { setSelected(null); setInfo(i); }} />
        <div className="sheet" style={{ bottom: 'calc(var(--ch) + 40px)' }}>{sheet()}</div>
      </Table>
      <BiddingBox auction={auction} active={!res} selected={selected} onSelect={(c) => { setInfo(null); setSelected(c); }} />
    </section>
  );
}

const num = (x: number) => x.toFixed(1).replace('.', ',');

function PlayAgain({ m, zoom, label, after, onAnswer, onNext, last }: PartProps & { m: PlayMistake; zoom: boolean }) {
  const auction: Auction = { dealer: m.dealer, calls: m.calls };
  const p = useMemo(() => tableFor({ deal: parseDealPbn(m.deal), auction: { dealer: m.dealer, calls: m.calls } }, m.plays)!, [m]);
  const [chosen, setChosen] = useState<Card | null>(null);
  const [res, setRes] = useState<{ ok: boolean; all: CardAverage[] } | null>(null);
  const [showInfo, setShowInfo] = useState(false);
  const [hidden, setHidden] = useState(false); // svaret er lagt bort, så du ser bordet
  const seat = toPlay(p);
  const shown = chosen ? { ...p, plays: [...p.plays, { seat, card: chosen }] } : p;
  const c = contract(auction)!;
  const done = tricks(p).completed.length;
  const def = defending(p);
  const dummy = dummyOf(p);
  const need = Number(c.call[0]) + 6;
  const ns = nsTricks(p);

  const choose = async (_s: Seat, card: Card) => {
    setChosen(card);
    setShowInfo(false);
    const all = await cardAverages(p);
    const mine = all.find((x) => sameCard(x.card, card))!;
    const ok = mine.avg >= all[0].avg - 0.15;
    setRes({ ok, all });
    onAnswer(ok);
  };

  const sheet = () => {
    if (!res || !chosen || hidden) return null;
    const mine = res.all.find((x) => sameCard(x.card, chosen))!;
    const old = res.all.find((x) => sameCard(x.card, m.made));
    const best = res.all.filter((x) => x.avg >= res.all[0].avg - 0.05).slice(0, 3).map((x) => cardText(x.card)).join(' eller ');
    const same = sameCard(chosen, m.made);
    return (
      <div className="lift">
        <div className="bigc">{cardText(chosen)}</div>
        <div>
          <p className="mean"><span className={`tag ${res.ok ? 'ok' : 'bad'}`}>{res.ok ? '✓ Riktig' : '✗ Ikke helt'}</span></p>
          {!same && <p className="why plain">
            {res.ok
              ? old && `${cardText(chosen)} gir i snitt ${num(mine.avg - old.avg)} stikk mer enn ${cardText(m.made)}, som du spilte sist.`
              : `${best} gir i snitt ${num(res.all[0].avg - mine.avg)} stikk mer enn ${cardText(chosen)}, når vi prøver mange fordelinger av kortene du ikke ser.`}
          </p>}
          {same && res.ok
            ? <p className="why plain">Du spilte det samme sist, og nå regnes det som riktig: analysen tar også hensyn til makkers markeringer.</p>
            : <p className="why plain"><b>{same ? 'Du spilte det samme sist:' : 'Fra sist:'}</b> {m.why}</p>}
          <p className="why">{res.ok ? after : 'Du får prøve igjen til slutt i runden.'}</p>
        </div>
      </div>
    );
  };

  return (
    <section className="view" id="v-play" aria-label="Øv på feilene dine: kortspill">
      <CardTable zoom={zoom} p={shown} collected={done} turn={chosen ? null : seat} active={chosen || !isMine(p, seat) ? null : seat} legal={chosen ? [] : legalCards(p, seat)}
        faceUp={!def ? ['N', 'S'] : p.plays.length ? ['S', dummy] : ['S']} onPlay={choose}>
        <div className="sheet" style={{ bottom: 'calc(var(--ch) + 40px)' }}>{showInfo ? <TableInfo auction={auction} p={p} onClose={() => setShowInfo(false)} /> : sheet()}</div>
      </CardTable>
      <div className="playbar">
        <div className="pinfo">
          <span className="pcontract"><BidText call={c.call} />{doubledText(c.doubled)} {SEAT_NAME[c.declarer]}</span>
          <Scoreboard ns={ns} ew={done - ns} need={need} defending={def} />
        </div>
        <p className="pstatus">
          {res ? label : chosen ? 'Regner …' : `${label}, stikk ${done + 1}: Hva spiller du fra ${SEAT_NAME[seat]}${seat === dummy ? ' (blindemann)' : ''} nå?`}
        </p>
        <div className="acts">
          {res && <button className="btn brass" onClick={onNext}>{last ? 'Ferdig' : 'Neste'}</button>}
          {res
            ? <button className="btn ghost" onClick={() => setHidden((v) => !v)}>{hidden ? 'Vis svaret' : 'Se bordet'}</button>
            : <button className="btn ghost" disabled={!!chosen} onClick={() => setShowInfo((v) => !v)}>{showInfo ? 'Skjul bud og stikk' : 'Bud og stikk'}</button>}
        </div>
      </div>
    </section>
  );
}
