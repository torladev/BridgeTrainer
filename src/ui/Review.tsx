import { useState } from 'react';
import { type Hand, type Seat, SEAT_NAME, SUITS_DESC, SUIT_SYMBOL, handInfo, isRed, rankLabel } from '../engine/cards';
import { contract, seatAt } from '../engine/auction';
import { explainCall } from '../bidding/engine';
import type { Session } from '../bidding/practice';
import { BidText } from './Bid';

const VERDICT = { ok: '✓ Riktig', warn: '! Akseptabelt', bad: '✗ Feil' } as const;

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

interface Props {
  session: Session;
  onNew: () => void;
  onReplay: () => void;
}

/** Gjennomgang etter budrunden: alle hender, tips og hvert bud med vurdering. */
export function Review({ session, onNew, onReplay }: Props) {
  const [tab, setTab] = useState<'tips' | 'bud'>('tips');
  const { deal, auction, evaluations } = session;
  const c = contract(auction);
  const evs = Object.entries(evaluations).map(([i, e]) => ({ i: Number(i), ...e }));
  const misses = evs.filter((e) => e.verdict !== 'ok');
  const okCount = evs.length - misses.length;

  return (
    <section className="view" id="v-rev">
      <div className="rail">
        <div className="felt">
          <HandText seat="N" hand={deal.N} ns style={{ left: '50%', top: 8, transform: 'translateX(-50%)' }} />
          <HandText seat="W" hand={deal.W} style={{ left: 12, top: '50%', transform: 'translateY(-50%)' }} />
          <HandText seat="E" hand={deal.E} style={{ right: 12, top: '50%', transform: 'translateY(-50%)', textAlign: 'right' }} />
          <HandText seat="S" hand={deal.S} ns style={{ left: '50%', bottom: 8, transform: 'translateX(-50%)' }} />
          <div className="badge">
            {c ? <BidText call={c.call} /> : 'Pass'}
            <small>{c ? `av ${SEAT_NAME[c.declarer]}` : 'Alle passet'}</small>
          </div>
        </div>
      </div>
      <div className="panel">
        <div className="ph">
          <h2>Gjennomgang</h2>
          <span className={`tag ${misses.length === 0 ? 'ok' : misses.some((m) => m.verdict === 'bad') ? 'bad' : 'warn'}`}>
            {okCount} av {evs.length} bud stemte
          </span>
        </div>
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'tips'} onClick={() => setTab('tips')}>Tips</button>
          <button role="tab" aria-selected={tab === 'bud'} onClick={() => setTab('bud')}>Budrunden</button>
        </div>
        <div className="pc">
          {tab === 'tips' && (
            <>
              {misses.length === 0 ? (
                <p style={{ marginTop: 0 }}>Alle budene dine stemte med systemet. Bra!</p>
              ) : (
                <ul>
                  {misses.map((m) => (
                    <li key={m.i}>
                      <b>
                        Du meldte <BidText call={m.call} />, systemet anbefaler <BidText call={m.recommended.call} />.
                      </b>{' '}
                      {m.text}
                    </li>
                  ))}
                </ul>
              )}
              <div className="acts">
                <button className="btn brass" onClick={onNew}>Ny hånd</button>
                <button className="btn ghost" onClick={onReplay}>Prøv samme hånd igjen</button>
              </div>
              <p className="why" style={{ marginTop: 12 }}>Spill av kortene med analyse kommer i neste versjon.</p>
            </>
          )}
          {tab === 'bud' &&
            auction.calls.map((call, i) => {
              const seat = seatAt(auction, i);
              const ev = evaluations[i];
              const e = explainCall(auction, i);
              return (
                <div className="ln" key={i}>
                  <span className="bb">
                    {SEAT_NAME[seat][0] === 'Ø' ? 'Ø' : SEAT_NAME[seat][0]} <BidText call={call} />
                  </span>
                  <div>
                    {ev && <span className={`tag ${ev.verdict}`}>{VERDICT[ev.verdict]}</span>}
                    {e.meaning}
                    {e.detail && e.system && <p>{e.detail}</p>}
                    {ev && ev.verdict !== 'ok' && <p>{ev.text}</p>}
                  </div>
                </div>
              );
            })}
        </div>
      </div>
    </section>
  );
}
