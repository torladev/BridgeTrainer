// Utspillsøvelser: Øst/Vest melder seg til en kontrakt, og du (Syd) spiller ut.
import { type Deal, type Seat, dealCards, handInfo, nextSeat, rng } from '../engine/cards';
import { type Auction, type Contract, contract, isFinished, toAct } from '../engine/auction';
import { chooseCall } from '../bidding/engine';

export interface LeadDeal {
  seed: number;
  deal: Deal;
  auction: Auction;
  contract: Contract;
}

const quiet = (d: Deal, s: Seat) => {
  const h = handInfo(d[s]);
  return h.hp <= 10 && Math.max(...Object.values(h.len)) <= 5;
};

const rotate = (d: Deal): Deal => ({ N: d.S, E: d.W, S: d.N, W: d.E });

/** Finner et spill der Øst blir spillefører, så Syd har utspillet. */
export function newLeadDeal(seed = Math.floor(Math.random() * 2 ** 31)): LeadDeal {
  for (let tries = 0; tries < 5000; tries++, seed++) {
    const random = rng(seed);
    let deal = dealCards(random);
    if (!quiet(deal, 'N') || !quiet(deal, 'S')) continue;
    let dealer: Seat = (['N', 'E', 'S', 'W'] as Seat[])[Math.floor(random() * 4)];
    const a: Auction = { dealer, calls: [] };
    while (!isFinished(a)) {
      const seat = toAct(a);
      a.calls.push(seat === 'E' || seat === 'W' ? chooseCall(a, deal[seat]).call : 'P');
      if (a.calls.length > 40) break;
    }
    let c = contract(a);
    if (!c || !isFinished(a)) continue;
    if (c.declarer === 'W') {
      deal = rotate(deal);
      dealer = nextSeat(dealer, 2);
      a.dealer = dealer;
      c = contract(a)!;
    }
    if (c.declarer !== 'E') continue;
    return { seed, deal, auction: a, contract: c };
  }
  throw new Error('Fant ingen utspillsøvelse');
}
