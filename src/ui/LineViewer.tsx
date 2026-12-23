import { useEffect, useState } from 'react';
import { type Seat, SEAT_NAME, SUIT_SYMBOL, isRed, rankLabel } from '../engine/cards';
import { type PlayState, defending, nsTricks } from '../play/game';
import { type PlayNote, cardText, lineSteps } from '../play/analysis';
import { useBackCloses } from './nav';

const POS: Record<Seat, React.CSSProperties> = {
  N: { left: '50%', top: 8, transform: 'translateX(-50%)' },
  S: { left: '50%', bottom: 8, transform: 'translateX(-50%)' },
  W: { left: 10, top: '50%', transform: 'translateY(-50%)' },
  E: { right: 10, top: '50%', transform: 'translateY(-50%)' },
};

/** Vindu som viser en fortsettelse stikk for stikk, med bla-knapper. */
export function LineViewer({ play, note, onClose }: { play: PlayState; note: PlayNote; onClose: () => void }) {
  const [which, setWhich] = useState<'better' | 'yours'>('better');
  const [k, setK] = useState(0);
  const steps = lineSteps(play, note, which);
  useBackCloses(onClose);
  useEffect(() => setK(0), [which]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setK((x) => Math.min(x + 1, steps.length - 1));
      if (e.key === 'ArrowLeft') setK((x) => Math.max(x - 1, 0));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [steps.length, onClose]);
  const step = steps[k];
  // Stillingen etter stikket som vises
  const before = steps.length ? (steps[0].number - 1) : 0;
  const ns0 = nsTricks({ ...play, plays: play.plays.slice(0, before * 4) });
  const nsNow = ns0 + steps.slice(0, k + 1).filter((x) => x.winner === 'N' || x.winner === 'S').length;
  const ewNow = before + k + 1 - nsNow;
  const alt = note.best[note.best.length - 1];
  const lines = note.lines!;
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label="Forslag stikk for stikk" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="tabs" role="tablist" style={{ padding: 0 }}>
          <button role="tab" aria-selected={which === 'better'} onClick={() => setWhich('better')}>Forslaget ({cardText(alt)})</button>
          <button role="tab" aria-selected={which === 'yours'} onClick={() => setWhich('yours')}>Slik du spilte ({cardText(note.card)})</button>
        </div>
        <p className="why" style={{ margin: '8px 0' }}>
          {which === 'better' ? `Med ${cardText(alt)} tar dere ${lines.better.ns} stikk` : `Med ${cardText(note.card)} tar dere ${lines.yours.ns} stikk`} med perfekt spill fra alle.
        </p>
        {step && (
          <>
            <div className="mini-felt">
              <div className="mini-label">Stikk {step.number}</div>
              {step.cards.map((x, i) => (
                <div key={i} className="mini-slot" style={POS[x.seat]}>
                  <small className={x.seat === step.winner ? 'win' : ''}>{SEAT_NAME[x.seat]}{i === 0 ? ' (ut)' : ''}</small>
                  <span className={`mini fc${isRed(x.card.suit) ? ' r' : ''}${x.seat === step.winner ? ' wincard' : ''}`} data-s={SUIT_SYMBOL[x.card.suit]}>
                    <span>{rankLabel(x.card.rank)}</span>
                    <em>{SUIT_SYMBOL[x.card.suit]}</em>
                  </span>
                </div>
              ))}
            </div>
            <p style={{ margin: '10px 0 2px' }}>{step.text}</p>
            <p className="why" style={{ margin: '0 0 8px' }}>Etter stikket: dere {nsNow}, {defending(play) ? 'spillefører' : 'motspillet'} {ewNow}.</p>
          </>
        )}
        <div className="modal-nav">
          <button className="btn ghost" disabled={k === 0} onClick={() => setK(k - 1)} aria-label="Forrige stikk">◀</button>
          <span>{k + 1} av {steps.length}</span>
          <button className="btn ghost" disabled={k >= steps.length - 1} onClick={() => setK(k + 1)} aria-label="Neste stikk">▶</button>
        </div>
        <div className="acts" style={{ marginTop: 10 }}><button className="btn" onClick={onClose}>Lukk</button></div>
      </div>
    </div>
  );
}
