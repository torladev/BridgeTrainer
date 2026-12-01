import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { type Card, type Seat, type Suit, SEAT_NAME, SUIT_NAME, SUIT_SYMBOL, isRed, partnerOf, rankLabel } from '../engine/cards';
import { type PlayState, tricks } from '../play/game';
import { sameCard } from '../play/pbn';

interface Props {
  p: PlayState;
  /** Antall stikk som er samlet inn (stikk etter dette vises fortsatt midt på bordet). */
  collected: number;
  /** Hånden du kan spille fra nå, og de lovlige kortene. */
  active: Seat | null;
  legal: Card[];
  hint?: Card[];
  /** Hender som vises med forsiden opp (spilte kort vises alltid). */
  faceUp: Seat[];
  onPlay: (seat: Seat, card: Card) => void;
  /** Trykk på bordet (brukes for å gå videre til neste stikk). */
  onTap?: () => void;
  /** To trykk: først forstørres fargen, så velger du kortet. */
  zoom?: boolean;
  /** Hvem som skal spille nå (vises tydelig ved hånden). */
  turn?: Seat | null;
  children?: ReactNode;
}

const SEATS: Seat[] = ['N', 'E', 'S', 'W'];
const key = (s: Seat, c: Card) => `${s}${c.suit}${c.rank}`;

/** Filtbordet med alle 52 kort. Kortene glir fra hånden til midten og samles inn av vinneren. */
export function CardTable({ p, collected, active, legal, hint = [], faceUp, onPlay, onTap, zoom = false, turn = null, children }: Props) {
  const felt = useRef<HTMLDivElement>(null);
  const els = useRef(new Map<string, HTMLDivElement>());
  const [size, setSize] = useState({ W: 0, H: 0 });
  const t = tricks(p);
  const isLegal = (s: Seat, c: Card) => active === s && legal.some((l) => sameCard(l, c));
  const [focus, setFocus] = useState<Suit | null>(null);
  useEffect(() => setFocus(null), [active, p.plays.length]);
  const choose = (s: Seat, c: Card) => {
    // Bare ett kort du kan spille i fargen: spill det med en gang, uten forstørring
    if (!zoom || legal.filter((l) => l.suit === c.suit).length === 1) return onPlay(s, c);
    setFocus(c.suit);
  };
  const zoomCards = focus && active ? legal.filter((c) => c.suit === focus).sort((a, b) => b.rank - a.rank) : [];

  useEffect(() => {
    const ro = new ResizeObserver(() => setSize({ W: felt.current!.clientWidth, H: felt.current!.clientHeight }));
    ro.observe(felt.current!);
    return () => ro.disconnect();
  }, []);

  useLayoutEffect(() => {
    const { W, H } = size;
    if (!W) return;
    // Kortstørrelse etter både bredde og høyde: to hender og stikket i midten må få plass
    // Kortbredde etter bordbredden: på mobil i stående ca. 55 px (før 42)
    const base = Math.min(66, Math.max(42, Math.round(W / 6.4)));
    const ch = Math.max(36, Math.min(Math.round(base * 1.45), Math.floor((H - 24) / 4.4)));
    const cw = Math.round(ch / 1.45);
    const bw = Math.round(cw * 0.72);
    const bh = Math.round(bw * 1.45);
    felt.current!.style.setProperty('--ch', `${ch}px`);
    felt.current!.style.setProperty('--cw', `${cw}px`);
    felt.current!.style.setProperty('--bh', `${faceUp.includes('N') ? ch : bh}px`);
    const cx = W / 2;
    const cy = H * 0.5;
    const slot: Record<Seat, [number, number, number]> = {
      N: [cx - cw / 2, cy - ch - 2, -3],
      S: [cx - cw / 2, cy + 2, 2],
      W: [cx - cw * 1.75, cy - ch / 2, -8],
      E: [cx + cw * 0.75, cy - ch / 2, 7],
    };
    const away: Record<Seat, [number, number]> = { N: [cx - cw / 2, -ch * 1.5], S: [cx - cw / 2, H + ch], W: [-cw * 2, cy], E: [W + cw, cy] };
    const playedIdx = new Map<string, number>();
    p.plays.forEach((x, i) => playedIdx.set(key(x.seat, x.card), i));
    const visibleFrom = collected * 4;

    for (const s of SEATS) {
      const remaining = p.deal[s].filter((c) => !playedIdx.has(key(s, c)));
      const open = faceUp.includes(s);
      p.deal[s].forEach((c) => {
        const e = els.current.get(key(s, c));
        if (!e) return;
        const pi = playedIdx.get(key(s, c));
        let x: number, y: number, r: number, op = 1, sc = 1, w = cw, h = ch;
        if (pi !== undefined) {
          if (pi >= visibleFrom) [x, y, r] = slot[s];
          else {
            [x, y] = away[t.completed[Math.floor(pi / 4)].winner];
            r = 0; op = 0; sc = 0.6;
          }
        } else {
          const i = remaining.findIndex((x2) => sameCard(x2, c));
          const k = i - (remaining.length - 1) / 2;
          if (s === 'S' || (s === 'N' && open)) {
            const step = Math.min(30, (W - 40 - cw) / Math.max(1, remaining.length - 1));
            x = cx - cw / 2 + k * step;
            y = s === 'S' ? H - ch - 8 + k * k * 0.35 : 8 + (36 - Math.min(36, k * k)) * 0.25;
            r = s === 'S' ? k * 2.2 : -k * 1.6;
            if (isLegal(s, c)) y += s === 'S' ? -10 : 10;
          } else if (s === 'N') {
            const step = Math.min(12, (W - 120) / 12);
            x = cx - bw / 2 + k * step;
            y = 6 + k * k * 0.12;
            r = 180 + k * 1.5;
            w = bw; h = bh;
          } else {
            const step = Math.min(7, H / 40);
            y = H * 0.5 - bh / 2 + k * step;
            x = s === 'W' ? 6 : W - bw - 6;
            r = s === 'W' ? 90 : -90;
            w = bw; h = bh;
          }
        }
        e.style.width = `${w}px`;
        e.style.height = `${h}px`;
        e.style.transform = `translate(${x}px,${y}px) rotate(${r}deg) scale(${sc})`;
        e.style.opacity = String(op);
        e.style.zIndex = pi !== undefined ? String(20 + (pi % 4)) : '1';
      });
    }
  });

  return (
    <div className="rail">
      <div className={`felt cardtable${onTap ? ' tappable' : ''}`} ref={felt} onClick={onTap}>
        {SEATS.map((s) =>
          p.deal[s].map((c) => {
            const played = p.plays.some((x) => x.seat === s && sameCard(x.card, c));
            const face = faceUp.includes(s) || played;
            const legalNow = isLegal(s, c);
            const isHint = active === s && hint.some((h) => sameCard(h, c));
            return (
              <div
                key={key(s, c)}
                ref={(e) => { if (e) els.current.set(key(s, c), e); }}
                className={`cd ${face ? `fc${isRed(c.suit) ? ' r' : ''}` : 'bk'}${legalNow ? ' legal' : ''}${active === s && !legalNow && !played ? ' dim' : ''}${isHint ? ' hint' : ''}`}
                data-s={face ? SUIT_SYMBOL[c.suit] : undefined}
                onClick={legalNow ? () => choose(s, c) : undefined}
                role={legalNow ? 'button' : undefined}
                aria-label={legalNow ? `Spill ${SUIT_SYMBOL[c.suit]}${rankLabel(c.rank)}` : undefined}
              >
                {face && <><span>{rankLabel(c.rank)}</span><em>{SUIT_SYMBOL[c.suit]}</em></>}
              </div>
            );
          }),
        )}
        {(['N', 'E', 'S', 'W'] as Seat[]).map((s) => {
          const dummy = s === partnerOf(p.declarer) && faceUp.includes(s) ? ' (blindemann)' : '';
          const text = s === 'S' ? `Syd · deg${dummy}` : `${SEAT_NAME[s]}${dummy}`;
          const pos: React.CSSProperties =
            s === 'W' ? { left: 12, top: 'calc(50% - 96px)' }
            : s === 'E' ? { right: 12, top: 'calc(50% - 96px)' }
            : s === 'N' ? { left: '50%', top: 'calc(var(--bh) + 16px)', transform: 'translateX(-50%)' }
            : { left: '50%', bottom: 'calc(var(--ch) + 18px)', transform: 'translateX(-50%)' };
          return (
            <div key={s} className={`seat${turn === s ? ' turn' : ''}`} style={pos}>
              {turn === s && (s === 'N' || s === 'S') && active === s ? `Din tur: ${text}` : text}
            </div>
          );
        })}
        {children}
        {zoomCards.length > 0 && active && (
          <div className="zoom" onClick={(e) => { e.stopPropagation(); setFocus(null); }}>
            <div className="zoomrow" onClick={(e) => e.stopPropagation()}>
              {zoomCards.map((c) => (
                <button
                  key={`${c.suit}${c.rank}`}
                  className={`zc${isRed(c.suit) ? ' r' : ''}${hint.some((h) => sameCard(h, c)) ? ' hint' : ''}`}
                  onClick={() => { setFocus(null); onPlay(active, c); }}
                  aria-label={`Spill ${SUIT_SYMBOL[c.suit]}${rankLabel(c.rank)}`}
                >
                  <span className="zr">{rankLabel(c.rank)}</span>
                  <span className="zs" aria-hidden="true">{SUIT_SYMBOL[c.suit]}</span>
                </button>
              ))}
            </div>
            <p className="zoomhint">Trykk på kortet du vil spille fra {SEAT_NAME[active]} ({SUIT_NAME[focus!]}). Trykk utenfor for å velge en annen farge.</p>
          </div>
        )}
      </div>
    </div>
  );
}
