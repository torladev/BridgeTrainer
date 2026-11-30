import { useState } from 'react';
import { type Card, type Seat, SEAT_NAME } from '../engine/cards';
import { explainCall } from '../bidding/engine';
import { type PlayState, leadAdvice } from '../play/game';
import { cardScores, cardText } from '../play/analysis';
import { sameCard } from '../play/pbn';
import { type LeadDeal, newLeadDeal } from '../play/leads';
import { CardTable } from './CardTable';
import { AuctionBox } from './AuctionBox';
import { BidText } from './Bid';

interface Props {
  onResult: (ok: boolean) => void;
  zoom: boolean;
}

type Result = { chosen: Card; score: number; best: number; bestCards: Card[]; adviceScore: number; verdict: 'ok' | 'warn' | 'bad' };

/** Du har utspillet mot motstandernes kontrakt. DDS viser hvor mange stikk hvert utspill gir motspillet. */
export function LeadView({ onResult, zoom }: Props) {
  const [ld, setLd] = useState<LeadDeal>(() => newLeadDeal());
  const [res, setRes] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState<number | null>(null);
  const trump = ld.contract.call[1] as PlayState['trump'];
  const base: PlayState = { deal: ld.deal, trump, declarer: 'E', plays: [] };
  const p: PlayState = res ? { ...base, plays: [{ seat: 'S', card: res.chosen }] } : base;
  const advice = leadAdvice(base, 'S');
  const need = Number(ld.contract.call[0]) + 6;
  const toBeat = 13 - need + 1;

  const choose = async (_s: Seat, c: Card) => {
    setBusy(true);
    setInfo(null);
    const scores = await cardScores(base);
    const best = Math.max(...scores.map((x) => x.score));
    const score = scores.find((x) => sameCard(x.card, c))!.score;
    const adviceScore = scores.find((x) => sameCard(x.card, advice.card))!.score;
    const verdict: Result['verdict'] = score === best ? 'ok' : score >= toBeat || best < toBeat ? 'warn' : 'bad';
    setRes({ chosen: c, score, best, bestCards: scores.filter((x) => x.score === best).map((x) => x.card), adviceScore, verdict });
    onResult(verdict === 'ok');
    setBusy(false);
  };

  const next = () => {
    setLd(newLeadDeal());
    setRes(null);
    setInfo(null);
  };

  const stikk = (n: number) => (n === 1 ? '1 stikk' : `${n} stikk`);
  const sheet = () => {
    if (info !== null) {
      const e = explainCall(ld.auction, info);
      return (
        <div className="lift">
          <div className="bigc f"><BidText call={ld.auction.calls[info]} /></div>
          <div>
            <p className="mean">{e.meaning}</p>
            {e.detail && <p className="why">{e.detail}</p>}
            <div className="acts"><button className="btn ghost" onClick={() => setInfo(null)}>Lukk</button></div>
          </div>
        </div>
      );
    }
    if (!res)
      return (
        <div className="lift">
          <div className="bigc"><BidText call={ld.contract.call} /></div>
          <div>
            <p className="mean">Øst spiller <BidText call={ld.contract.call} />. Du har utspillet.</p>
            <p className="why">Motspillet trenger {stikk(toBeat)} for å beite. Trykk på budene for å se hva de betyr, og velg et kort fra hånden din.</p>
          </div>
        </div>
      );
    const tag = { ok: ['ok', '✓ Beste utspill'], warn: ['warn', '! Greit utspill'], bad: ['bad', '✗ Dette lar kontrakten stå'] }[res.verdict];
    return (
      <div className="lift">
        <div className="bigc">{cardText(res.chosen)}</div>
        <div>
          <p className="mean"><span className={`tag ${tag[0]}`}>{tag[1]}</span></p>
          <p className="why plain">
            Med {cardText(res.chosen)} tar motspillet {stikk(res.score)} med perfekt spill
            {res.verdict !== 'ok' && <>, mot {stikk(res.best)} med det beste utspillet ({res.bestCards.slice(0, 4).map(cardText).join(', ')})</>}.
            {' '}Motspillet trengte {stikk(toBeat)}.
          </p>
          <p className="why plain">
            <b>Standardutspillet er {cardText(advice.card)}.</b> {advice.reason} {!sameCard(advice.card, res.chosen) && `Det gir ${stikk(res.adviceScore)}.`}
          </p>
          <p className="why">Analysen ser alle kortene, så det beste utspillet kan være flaks. Standardutspillet er det som lønner seg i det lange løp.</p>
          <div className="acts"><button className="btn brass" onClick={next}>Nytt utspill</button></div>
        </div>
      </div>
    );
  };

  return (
    <section className="view" id="v-play">
      <CardTable zoom={zoom} p={p} collected={0} active={res || busy ? null : 'S'} legal={ld.deal.S} faceUp={['S']} onPlay={choose}>
        <AuctionBox auction={ld.auction} animateFrom={999} baseDelay={0} evaluations={{}} onTap={(i) => setInfo(i)} />
        <div className="sheet" style={{ bottom: 'calc(var(--ch) + 40px)' }}>{sheet()}</div>
      </CardTable>
      <div className="playbar">
        <div className="pinfo">
          <span className="pcontract"><BidText call={ld.contract.call} /> {SEAT_NAME.E}</span>
          <span>Utspill fra Syd</span>
        </div>
        <p className="pstatus">{busy ? 'Regner …' : res ? 'Se resultatet over' : 'Velg utspill'}</p>
        <div className="acts"><button className="btn ghost" onClick={next}>Hopp over</button></div>
      </div>
    </section>
  );
}
