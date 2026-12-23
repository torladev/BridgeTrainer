import { useState } from 'react';
import { SEAT_NAME } from '../engine/cards';
import { contract } from '../engine/auction';
import { themeTitle } from '../bidding/practice';
import { gameToPbn, parseDealPbn } from '../play/pbnExport';
import { nsTricks } from '../play/game';
import { type GameRecord, downloadText, shareText } from './history';
import { BidText, doubledText } from './Bid';

interface Props {
  games: GameRecord[];
  onOpen: (g: GameRecord) => void;
  onClear: () => void;
}

export function recordToPbn(g: GameRecord, board: number): string {
  const deal = parseDealPbn(g.deal);
  const auction = { dealer: g.dealer, calls: g.calls };
  const c = contract(auction);
  const play = c && g.plays.length === 52 ? { deal, trump: c.call[1] as never, declarer: c.declarer, plays: g.plays } : null;
  return gameToPbn({ date: g.date, board, deal, auction, play });
}

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString('nb-NO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Tidligere spill: åpne gjennomgangen igjen, eller del spillet som PBN. */
export function History({ games, onOpen, onClear }: Props) {
  const [status, setStatus] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState(false);

  const share = async (g: GameRecord, i: number) => {
    const r = await shareText('Bridgespill fra BridgeTrainer', recordToPbn(g, games.length - i));
    setStatus((s) => ({ ...s, [g.id]: r === 'copied' ? 'Kopiert – lim inn der du vil' : r === 'shared' ? 'Delt' : 'Kunne ikke dele' }));
  };
  const downloadAll = () => {
    const text = games.map((g, i) => recordToPbn(g, games.length - i)).reverse().join('\n');
    downloadText(`bridgetrainer-${new Date().toISOString().slice(0, 10)}.pbn`, text);
  };

  return (
    <section className="view" id="v-history">
      <div className="hh">
        <h1>Tidligere spill</h1>
        {games.length > 0 && (
          <div className="acts">
            <button className="btn ghost" onClick={downloadAll}>Last ned alle (.pbn)</button>
            {confirm ? (
              <>
                <button className="btn" style={{ background: 'var(--bad)' }} onClick={() => { onClear(); setConfirm(false); }}>Ja, slett alle</button>
                <button className="btn ghost" onClick={() => setConfirm(false)}>Avbryt</button>
              </>
            ) : (
              <button className="btn ghost" onClick={() => setConfirm(true)}>Slett historikken</button>
            )}
          </div>
        )}
      </div>
      {games.length === 0 && (
        <p className="empty-h">Her kommer spillene du har spilt. Spill en hånd, så dukker den opp her – med gjennomgangen klar.</p>
      )}
      <ul className="games">
        {games.map((g, i) => {
          const auction = { dealer: g.dealer, calls: g.calls };
          const c = contract(auction);
          const played = g.plays.length === 52;
          let result = 'Ikke spilt';
          if (c && played) {
            const deal = parseDealPbn(g.deal);
            const ns = nsTricks({ deal, trump: c.call[1] as never, declarer: c.declarer, plays: g.plays });
            const need = Number(c.call[0]) + 6;
            if (c.declarer === 'E' || c.declarer === 'W') result = 13 - ns >= need ? `De tok ${13 - ns} stikk, kontrakten sto` : `De gikk ${need - 13 + ns} bet`;
            else result = `${ns} stikk${ns >= need ? (ns > need ? `, +${ns - need}` : ', står') : `, ${need - ns} bet`}`;
          } else if (!c) result = 'Alle passet';
          else if (g.plays.length) result = `Ikke ferdig: ${Math.floor(g.plays.length / 4)} av 13 stikk spilt`;
          const theme = themeTitle(g.theme);
          return (
            <li key={g.id} className="game">
              <div className="gmain">
                <span className="gc">{c ? <BidText call={c.call} /> : 'Pass'}{c && <small>{doubledText(c.doubled)} {SEAT_NAME[c.declarer]}</small>}</span>
                <span className="gmeta">{fmtDate(g.date)} · {theme}</span>
                <span className="gres">{result}{g.bids.n > 0 && ` · ${g.bids.ok} av ${g.bids.n} bud riktige`}</span>
                {status[g.id] && <span className="gstat">{status[g.id]}</span>}
              </div>
              <div className="acts">
                <button className="btn" onClick={() => onOpen(g)}>{c && !played && g.plays.length > 0 ? 'Spill videre' : 'Gjennomgang'}</button>
                <button className="btn ghost" onClick={() => share(g, i)}>Del</button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
