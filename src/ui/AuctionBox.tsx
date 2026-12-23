import { useEffect, useRef } from 'react';
import { type Seat, SEAT_SHORT } from '../engine/cards';
import { type Auction, isFinished, seatAt, toAct } from '../engine/auction';
import type { Evaluation } from '../bidding/engine';
import { BidText } from './Bid';

const COLS: Seat[] = ['W', 'N', 'E', 'S'];
const FROM: Record<Seat, [string, string]> = { N: ['0', '-50px'], S: ['0', '50px'], W: ['-50px', '0'], E: ['50px', '0'] };

interface Props {
  auction: Auction;
  /** Bud fra og med denne indeksen glir inn med animasjon. */
  animateFrom: number;
  baseDelay: number;
  evaluations: Record<number, Evaluation>;
  onTap: (index: number) => void;
}

/** Budrunden midt på bordet. Hvert bud er et budkort som kan trykkes på for forklaring. */
export function AuctionBox({ auction, animateFrom, baseDelay, evaluations, onTap }: Props) {
  const offset = COLS.indexOf(auction.dealer);
  const waiting = !isFinished(auction) && toAct(auction) === 'S';
  // Lange budrunder får ikke plass: hold de siste budene synlige
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight }); }, [auction.calls.length]);
  return (
    <div ref={box} className="auc" style={{ top: 'calc(var(--bh) + 26px)' }} aria-label="Budrunden">
      {COLS.map((s) => (
        <span key={s} className={`h${s === auction.dealer ? ' dealer' : ''}`}>{SEAT_SHORT[s]}</span>
      ))}
      {Array.from({ length: offset }, (_, i) => <span key={`e${i}`} />)}
      {auction.calls.map((c, i) => {
        const seat = seatAt(auction, i);
        const [dx, dy] = FROM[seat];
        const anim = i >= animateFrom;
        const ev = evaluations[i];
        return (
          <button
            key={i}
            className={`mb${c === 'P' ? ' p' : ''}${anim ? ' anim' : ''}${ev ? ` ${ev.verdict}` : ''}`}
            style={{ ['--dx' as string]: dx, ['--dy' as string]: dy, animationDelay: `${baseDelay + (i - animateFrom) * 450}ms` }}
            onClick={() => onTap(i)}
            aria-label={`${SEAT_SHORT[seat]}: ${c}`}
          >
            <BidText call={c} />
          </button>
        );
      })}
      {waiting && <span className="q">?</span>}
    </div>
  );
}
