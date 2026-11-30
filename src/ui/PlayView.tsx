import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { type Card, type Seat, SEAT_NAME, SUIT_SYMBOL, isRed, rankLabel } from '../engine/cards';
import { type PlayState, dummyOf, isOver, legalCards, nsTricks, robotCard, toPlay, tricks } from '../play/game';
import { bestCards } from '../play/analysis';
import { sameCard } from '../play/pbn';
import { BidText } from './Bid';

interface Props {
  initial: PlayState;
  help: boolean;
  contractCall: string;
  onDone: (p: PlayState) => void;
}

const SEATS: Seat[] = ['N', 'E', 'S', 'W'];
const key = (s: Seat, c: Card) => `${s}${c.suit}${c.rank}`;

/** Spillebordet: du spiller både spilleførers og blindemanns kort, robotene spiller motspill. */
export function PlayView({ initial, help, contractCall, onDone }: Props) {
  const [p, setP] = useState<PlayState>(initial);
  const [collected, setCollected] = useState(0);
  const [hint, setHint] = useState<Card[]>([]);
  const [auto, setAuto] = useState(false);
  const felt = useRef<HTMLDivElement>(null);
  const els = useRef(new Map<string, HTMLDivElement>());
  const [size, setSize] = useState({ W: 0, H: 0 });

  const t = tricks(p);
  const completed = t.completed.length;
  const waiting = completed > collected; // stikket vises før det samles inn
  const over = isOver(p);
  const seat = toPlay(p);
  const userTurn = !over && !waiting && (seat === 'N' || seat === 'S');
  const legal = userTurn ? legalCards(p, seat) : [];
  const declarer = p.declarer;
  const dummy = dummyOf(p);

  const play = (s: Seat, card: Card) => {
    setHint([]);
    setP((old) => ({ ...old, plays: [...old.plays, { seat: s, card }] }));
  };

  // Samle inn stikket etter en kort pause
  useEffect(() => {
    if (!waiting) return;
    const id = setTimeout(() => setCollected(completed), auto ? 450 : 1000);
    return () => clearTimeout(id);
  }, [waiting, completed, auto]);

  // Robotene spiller, og «spill resten» bruker beste kort
  useEffect(() => {
    if (over || waiting) return;
    if (seat === 'E' || seat === 'W') {
      const id = setTimeout(() => play(seat, robotCard(p, seat)), auto ? 250 : 650);
      return () => clearTimeout(id);
    }
    if (auto) {
      let live = true;
      bestCards(p).then((cs) => live && setTimeout(() => live && play(seat, cs[0]), 250));
      return () => { live = false; };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p, waiting, auto]);

  // Følg størrelsen på bordet
  useEffect(() => {
    const ro = new ResizeObserver(() => setSize({ W: felt.current!.clientWidth, H: felt.current!.clientHeight }));
    ro.observe(felt.current!);
    return () => ro.disconnect();
  }, []);

  // Plasser alle kortene
  useLayoutEffect(() => {
    const { W, H } = size;
    if (!W) return;
    const cw = W < 520 ? 42 : 56;
    const ch = Math.round(cw * 1.45);
    const bw = Math.round(cw * 0.72);
    const bh = Math.round(bw * 1.45);
    const cx = W / 2;
    const cy = H * 0.47;
    const slot: Record<Seat, [number, number, number]> = {
      N: [cx - cw / 2, cy - ch - 2, -3],
      S: [cx - cw / 2, cy + 2, 2],
      W: [cx - cw * 1.75, cy - ch / 2, -8],
      E: [cx + cw * 0.75, cy - ch / 2, 7],
    };
    const away: Record<Seat, [number, number]> = { N: [cx - cw / 2, -ch * 1.5], S: [cx - cw / 2, H + ch], W: [-cw * 2, cy], E: [W + cw, cy] };
    const playedIdx = new Map<string, number>();
    p.plays.forEach((x, i) => playedIdx.set(key(x.seat, x.card), i));
    const visibleTrickStart = collected * 4;

    for (const s of SEATS) {
      const remaining = p.deal[s].filter((c) => !playedIdx.has(key(s, c)));
      p.deal[s].forEach((c) => {
        const e = els.current.get(key(s, c));
        if (!e) return;
        const pi = playedIdx.get(key(s, c));
        const face = s === 'N' || s === 'S';
        let x: number, y: number, r: number, op = 1, sc = 1;
        if (pi !== undefined) {
          const trickNo = Math.floor(pi / 4);
          if (pi >= visibleTrickStart) {
            [x, y, r] = slot[s];
            if (!face) { x += (cw - cw) / 2; }
          } else {
            const w = t.completed[trickNo].winner;
            [x, y] = away[w];
            r = 0; op = 0; sc = 0.6;
          }
          e.style.width = `${cw}px`;
          e.style.height = `${ch}px`;
        } else {
          const i = remaining.findIndex((x2) => sameCard(x2, c));
          const k = i - (remaining.length - 1) / 2;
          if (s === 'S' || s === 'N') {
            const step = Math.min(30, (W - 40 - cw) / Math.max(1, remaining.length - 1));
            x = cx - cw / 2 + k * step;
            y = s === 'S' ? H - ch - 8 + k * k * 0.35 : 8 + (36 - Math.min(36, k * k)) * 0.25;
            r = s === 'S' ? k * 2.2 : -k * 1.6;
            const isLegal = userTurn && seat === s && legal.some((l) => sameCard(l, c));
            if (isLegal) y += s === 'S' ? -10 : 10;
            e.style.width = `${cw}px`;
            e.style.height = `${ch}px`;
          } else {
            const step = Math.min(7, H / 40);
            y = H * 0.47 - bh / 2 + k * step;
            x = s === 'W' ? 6 : W - bw - 6;
            r = s === 'W' ? 90 : -90;
            e.style.width = `${bw}px`;
            e.style.height = `${bh}px`;
          }
        }
        e.style.transform = `translate(${x}px,${y}px) rotate(${r}deg) scale(${sc})`;
        e.style.opacity = String(op);
        e.style.zIndex = pi !== undefined ? String(20 + (pi % 4)) : '1';
      });
    }
  });

  const ns = nsTricks(p);
  const ew = completed - ns;
  const level = Number(contractCall[0]);
  const need = level + 6;
  const status = over
    ? ns >= need
      ? `Ferdig: ${ns} stikk – kontrakten står${ns > need ? ` med ${ns - need} overstikk` : ''}.`
      : `Ferdig: ${ns} stikk – ${need - ns} bet.`
    : userTurn
      ? `Din tur: spill fra ${SEAT_NAME[seat]}${seat === dummy ? ' (blindemann)' : ''}`
      : `${SEAT_NAME[seat]} tenker …`;

  return (
    <section className="view" id="v-play">
      <div className="rail">
        <div className="felt" ref={felt}>
          {SEATS.map((s) =>
            p.deal[s].map((c) => {
              const played = p.plays.some((x) => x.seat === s && sameCard(x.card, c));
              const face = s === 'N' || s === 'S' || played;
              const isLegal = userTurn && seat === s && legal.some((l) => sameCard(l, c));
              const isHint = hint.some((h) => sameCard(h, c)) && seat === s;
              return (
                <div
                  key={key(s, c)}
                  ref={(e) => { if (e) els.current.set(key(s, c), e); }}
                  className={`cd ${face ? `fc${isRed(c.suit) ? ' r' : ''}` : 'bk'}${isLegal ? ' legal' : ''}${userTurn && seat === s && !isLegal && !played ? ' dim' : ''}${isHint ? ' hint' : ''}`}
                  data-s={face ? SUIT_SYMBOL[c.suit] : undefined}
                  onClick={isLegal ? () => play(s, c) : undefined}
                  role={isLegal ? 'button' : undefined}
                  aria-label={isLegal ? `Spill ${SUIT_SYMBOL[c.suit]}${rankLabel(c.rank)}` : undefined}
                >
                  {face && <><span>{rankLabel(c.rank)}</span><em>{SUIT_SYMBOL[c.suit]}</em></>}
                </div>
              );
            }),
          )}
          <div className="seat" style={{ left: 12, top: 'calc(47% - 96px)' }}>{SEAT_NAME.W}</div>
          <div className="seat" style={{ right: 12, top: 'calc(47% - 96px)' }}>{SEAT_NAME.E}</div>
        </div>
      </div>
      <div className="playbar">
        <div className="pinfo">
          <span className="pcontract"><BidText call={contractCall} /> {SEAT_NAME[declarer]}</span>
          <span>Dere {ns} · De {ew}</span>
        </div>
        <p className="pstatus">{status}</p>
        <div className="acts">
          {over ? (
            <button className="btn brass" onClick={() => onDone(p)}>Se gjennomgang</button>
          ) : (
            <>
              {help && <button className="btn ghost" disabled={!userTurn} onClick={() => bestCards(p).then(setHint)}>Hint</button>}
              <button className="btn ghost" disabled={auto} onClick={() => setAuto(true)}>Spill resten for meg</button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
