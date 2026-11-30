// Eksport og import av spill i PBN-format (Portable Bridge Notation), som andre bridgeprogrammer kan lese.
import { type Card, type Deal, type Seat, type Suit, SUITS_DESC, nextSeat, sortHand } from '../engine/cards';
import { type Auction, contract, isBid } from '../engine/auction';
import { type PlayState, nsTricks, tricks } from './game';
import { dealPbn } from './pbn';

const RANKS: Record<string, number> = { A: 14, K: 13, Q: 12, J: 11, T: 10 };
const rankChar = (r: number) => ({ 14: 'A', 13: 'K', 12: 'Q', 11: 'J', 10: 'T' } as Record<number, string>)[r] ?? String(r);

/** Leser en utdeling i PBN-format ('N:KJ73.5.AK984.K82 ...'). */
export function parseDealPbn(s: string): Deal {
  const [first, rest] = s.split(':');
  const deal = { N: [], E: [], S: [], W: [] } as Deal;
  let seat = first as Seat;
  for (const hand of rest.trim().split(/\s+/)) {
    hand.split('.').forEach((part, i) => {
      for (const ch of part) deal[seat].push({ suit: SUITS_DESC[i] as Suit, rank: RANKS[ch] ?? Number(ch) });
    });
    deal[seat] = sortHand(deal[seat]);
    seat = nextSeat(seat);
  }
  return deal;
}

const pbnCall = (c: string) => (c === 'P' ? 'Pass' : c === 'X' || c === 'XX' ? c : c[1] === 'N' ? `${c[0]}NT` : c);
const pbnCard = (c: Card) => `${c.suit}${rankChar(c.rank)}`;

export interface GameForExport {
  date: string; // ISO
  board: number;
  deal: Deal;
  auction: Auction;
  play?: PlayState | null;
}

/** Ett spill som PBN-tekst. */
export function gameToPbn(g: GameForExport): string {
  const d = new Date(g.date);
  const date = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
  const c = contract(g.auction);
  const lines = [
    '[Event "BridgeTrainer"]',
    `[Date "${date}"]`,
    `[Board "${g.board}"]`,
    '[West "Robot"]',
    '[North "Robot (makker)"]',
    '[East "Robot"]',
    '[South "Deg"]',
    `[Dealer "${g.auction.dealer}"]`,
    '[Vulnerable "None"]',
    `[Deal "${dealPbn(g.deal)}"]`,
    `[Declarer "${c ? c.declarer : ''}"]`,
    `[Contract "${c ? pbnCall(c.call) + c.doubled : 'Pass'}"]`,
  ];
  if (g.play && g.play.plays.length === 52) lines.push(`[Result "${nsTricks(g.play)}"]`);
  // Budrunden, fire bud per linje
  lines.push(`[Auction "${g.auction.dealer}"]`);
  const calls = g.auction.calls.map(pbnCall);
  for (let i = 0; i < calls.length; i += 4) lines.push(calls.slice(i, i + 4).join(' '));
  // Kortspillet: én linje per stikk, kolonner i fast rekkefølge fra utspilleren
  if (g.play && g.play.plays.length && c && isBid(c.call)) {
    const leader = nextSeat(c.declarer);
    lines.push(`[Play "${leader}"]`);
    const t = tricks(g.play);
    const all = [...t.completed.map((x) => x.cards), ...(t.current.length ? [t.current] : [])];
    for (const trick of all) {
      const cols: string[] = [];
      for (let k = 0; k < 4; k++) {
        const seat = nextSeat(leader, k);
        const played = trick.find((x) => x.seat === seat);
        cols.push(played ? pbnCard(played.card) : '-');
      }
      lines.push(cols.join(' '));
    }
    if (g.play.plays.length < 52) lines.push('*');
  }
  return lines.join('\n') + '\n';
}
