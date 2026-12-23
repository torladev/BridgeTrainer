import { type Seat, SEAT_NAME, SEAT_SHORT, SUIT_SYMBOL, isRed, rankLabel } from '../engine/cards';
import { type Auction, seatAt } from '../engine/auction';
import { type PlayState, defending, tricks } from '../play/game';
import { shownBy, shownText } from '../bidding/engine';
import { readAt, signalAt, signalText } from '../play/signals';
import { BidText } from './Bid';

const COLS: Seat[] = ['W', 'N', 'E', 'S'];

/** Budrunden og siste stikk, vist når du trykker «Bud og stikk» under spillet. */
export function TableInfo({ auction, p, onClose }: { auction?: Auction; p: PlayState; onClose: () => void }) {
  const done = tricks(p).completed;
  const last = done[done.length - 1];
  const known = auction ? (['N', 'E', 'W'] as Seat[]).map((s) => ({ s, text: shownText(shownBy(auction, s)) })).filter((x) => x.text) : [];
  // Markeringene i siste stikk (bare når dere spiller motspill)
  const at = (s: Seat) => (done.length - 1) * 4 + last.cards.findIndex((x) => x.seat === s);
  const sig = last && defending(p) ? signalAt(p, at('N')) : null;
  const mine = last && defending(p) ? readAt(p, at('S')) : null;
  return (
    <div className="lift info" onClick={(e) => e.stopPropagation()}>
      <div className="infobody">
        {auction && (
          <>
            <p className="mean">Budrunden</p>
            <div className="minigrid">
              {COLS.map((s) => <span key={s} className="h">{SEAT_SHORT[s]}</span>)}
              {Array.from({ length: COLS.indexOf(auction.dealer) }, (_, i) => <span key={`e${i}`} />)}
              {auction.calls.map((c, i) => (
                <span key={i} className={seatAt(auction, i) === 'S' ? 'you' : ''}><BidText call={c} /></span>
              ))}
            </div>
            {known.map((x) => <p key={x.s} className="why" style={{ margin: '6px 0 0' }}>{SEAT_NAME[x.s]} har vist {x.text}.</p>)}
          </>
        )}
        <p className="mean" style={{ marginTop: auction ? 10 : 0 }}>{last ? `Siste stikk (stikk ${done.length})` : 'Siste stikk'}</p>
        {last ? (
          <>
            <div className="lasttrick">
              {last.cards.map((x) => (
                <span key={x.seat} className={x.seat === last.winner ? 'win' : ''}>
                  <small>{SEAT_NAME[x.seat]}{x.seat === last.winner ? ' vant' : ''}</small>
                  <span className={`mini fc${isRed(x.card.suit) ? ' r' : ''}`} data-s={SUIT_SYMBOL[x.card.suit]}>
                    <span>{rankLabel(x.card.rank)}</span>
                    <em>{SUIT_SYMBOL[x.card.suit]}</em>
                  </span>
                </span>
              ))}
            </div>
            <p className="why" style={{ margin: '6px 0 0' }}>{SEAT_NAME[last.cards[0].seat]} spilte ut, {SEAT_NAME[last.winner]} vant.{sig && ` Nord la ${SUIT_SYMBOL[sig.card.suit]}${rankLabel(sig.card.rank)}: ${signalText(sig)}.`}{mine && ` Du la ${SUIT_SYMBOL[mine.card.suit]}${rankLabel(mine.card.rank)}: ${signalText(mine)}.`}</p>
          </>
        ) : (
          <p className="why" style={{ margin: 0 }}>Ingen stikk er ferdigspilt ennå.</p>
        )}
        <div className="acts" style={{ marginTop: 10 }}><button className="btn ghost" onClick={onClose}>Lukk</button></div>
      </div>
    </div>
  );
}
