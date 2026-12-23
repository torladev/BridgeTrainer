import type { Strain } from '../engine/cards';
import { type Auction, contract } from '../engine/auction';
import type { Deal } from '../engine/cards';
import { shownBy } from '../bidding/engine';
import type { PlayState } from './game';

/** Kortene på bordet etter budrunden, med det alle har vist. Null når alle passet. */
export function tableFor(s: { deal: Deal; auction: Auction }, plays: PlayState['plays']): PlayState | null {
  const c = contract(s.auction);
  if (!c) return null;
  const a = s.auction;
  return { deal: s.deal, trump: c.call[1] as Strain, declarer: c.declarer, plays, shown: { N: shownBy(a, 'N'), E: shownBy(a, 'E'), S: shownBy(a, 'S'), W: shownBy(a, 'W') } };
}
