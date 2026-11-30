import { useEffect, useState } from 'react';
import { STRAINS } from '../engine/cards';
import { type Auction, type Call, isLegal, lastBidIndex, level, makeBid } from '../engine/auction';
import { BidText } from './Bid';

interface Props {
  auction: Auction;
  active: boolean;
  selected: Call | null;
  onSelect: (c: Call) => void;
}

/** Budboksen: velg trinn, så budkort. Pass, Dobl og Redobl i egne farger som i en ekte budboks. */
export function BiddingBox({ auction, active, selected, onSelect }: Props) {
  const lowest = () => {
    const li = lastBidIndex(auction);
    if (li < 0) return 1;
    const c = auction.calls[li];
    return c[1] === 'N' ? Math.min(7, level(c) + 1) : level(c);
  };
  const [lvl, setLvl] = useState(lowest);
  useEffect(() => setLvl(lowest()), [auction.calls.length]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="tray" aria-label="Budboks">
      <div className="trow lv">
        {[1, 2, 3, 4, 5, 6, 7].map((l) => (
          <button key={l} className="tab" aria-pressed={lvl === l} disabled={!active || !isLegal(auction, makeBid(l, 'N'))} onClick={() => setLvl(l)}>
            {l}
          </button>
        ))}
      </div>
      <div className="trow st">
        {STRAINS.map((s) => {
          const c = makeBid(lvl, s);
          return (
            <button key={s} className="bc" aria-pressed={selected === c} disabled={!active || !isLegal(auction, c)} onClick={() => onSelect(c)}>
              <BidText call={c} />
            </button>
          );
        })}
      </div>
      <div className="trow cl">
        <button className="call p" aria-pressed={selected === 'P'} disabled={!active} onClick={() => onSelect('P')}>Pass</button>
        <button className="call x" aria-pressed={selected === 'X'} disabled={!active || !isLegal(auction, 'X')} onClick={() => onSelect('X')}>Dobl</button>
        <button className="call xx" aria-pressed={selected === 'XX'} disabled={!active || !isLegal(auction, 'XX')} onClick={() => onSelect('XX')}>Redobl</button>
      </div>
    </div>
  );
}
