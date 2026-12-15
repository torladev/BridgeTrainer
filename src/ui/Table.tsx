import { type ReactNode, useEffect, useLayoutEffect, useRef } from 'react';
import { type Deal, type Seat, handInfo, isRed, rankLabel, SUIT_SYMBOL } from '../engine/cards';
import { ruleOf20 } from '../bidding/system';
import { cfg } from '../bidding/config';

interface Props {
  deal: Deal;
  /** Endres for hver ny utdeling, og starter utdelingsanimasjonen. */
  dealKey: string;
  showHp: boolean;
  children?: ReactNode;
}

const ORDER: Seat[] = ['E', 'S', 'W', 'N']; // utdeling med klokka, giver Nord

/** Filtbordet med vifte-hender. Syds kort vises, de andre ligger med baksiden opp. */
export function Table({ deal, dealKey, showHp, children }: Props) {
  const felt = useRef<HTMLDivElement>(null);
  const cards = useRef<Record<Seat, (HTMLDivElement | null)[]>>({ N: [], E: [], S: [], W: [] });

  const geometry = () => {
    const el = felt.current!;
    const W = el.clientWidth;
    const H = el.clientHeight;
    // Kortstørrelse etter både bredde og høyde (liggende mobil har lite høyde)
    const base = Math.min(66, Math.max(44, Math.round(W / 6.4)));
    const ch = Math.max(40, Math.min(Math.round(base * 1.45), Math.floor((H - 30) / 4.4)));
    const cw = Math.round(ch / 1.45);
    const bw = Math.round(cw * 0.72);
    const bh = Math.round(bw * 1.45);
    el.style.setProperty('--ch', `${ch}px`);
    el.style.setProperty('--cw', `${cw}px`);
    el.style.setProperty('--bh', `${bh}px`);
    return { W, H, cw, ch, bw, bh };
  };

  const target = (s: Seat, i: number, g: ReturnType<typeof geometry>): [number, number, number] => {
    const k = i - 6;
    if (s === 'S') {
      const step = Math.min(32, (g.W - 40 - g.cw) / 12);
      return [g.W / 2 - g.cw / 2 + k * step, g.H - g.ch - 8 + k * k * 0.35, k * 2.2];
    }
    if (s === 'N') {
      const step = Math.min(12, (g.W - 120) / 12);
      return [g.W / 2 - g.bw / 2 + k * step, 6 + k * k * 0.12, 180 + k * 1.5];
    }
    const step = Math.min(7, g.H / 40);
    const y = g.H * 0.36 - g.bh / 2 + k * step;
    return s === 'W' ? [10 - g.bw * 0.1 + k * k * 0.1, y, 90 + k * 1.5] : [g.W - g.bw - 10 + g.bw * 0.1 - k * k * 0.1, y, -90 - k * 1.5];
  };

  const place = (e: HTMLDivElement | null, x: number, y: number, r: number, sc = 1, op = 1) => {
    if (!e) return;
    e.style.transform = `translate(${x}px,${y}px) rotate(${r}deg) scale(${sc})`;
    e.style.opacity = String(op);
  };

  const size = (g: ReturnType<typeof geometry>) => {
    for (const s of ORDER)
      cards.current[s].forEach((e) => {
        if (!e) return;
        e.style.width = `${s === 'S' ? g.cw : g.bw}px`;
        e.style.height = `${s === 'S' ? g.ch : g.bh}px`;
      });
  };

  const layout = () => {
    const g = geometry();
    size(g);
    for (const s of ORDER) cards.current[s].forEach((e, i) => place(e, ...target(s, i, g)));
  };

  // Utdeling med animasjon
  useLayoutEffect(() => {
    const el = felt.current!;
    const g = geometry();
    size(g);
    el.classList.add('noanim');
    for (const s of ORDER) cards.current[s].forEach((e) => { place(e, g.W / 2 - 20, g.H / 2 - 30, 0, 0.4, 0); if (e) e.style.transitionDelay = '0ms'; });
    void el.offsetHeight;
    el.classList.remove('noanim');
    const raf = requestAnimationFrame(() => {
      for (let i = 0; i < 13; i++)
        ORDER.forEach((s, j) => {
          const e = cards.current[s][i];
          if (e) e.style.transitionDelay = `${(i * 4 + j) * 22}ms`;
          place(e, ...target(s, i, g));
        });
    });
    const t = setTimeout(() => ORDER.forEach((s) => cards.current[s].forEach((e) => e && (e.style.transitionDelay = '0ms'))), 1800);
    return () => { cancelAnimationFrame(raf); clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dealKey]);

  // Tilpass til skjermstørrelsen
  useEffect(() => {
    const el = felt.current!;
    const ro = new ResizeObserver(() => {
      el.classList.add('noanim');
      layout();
      requestAnimationFrame(() => el.classList.remove('noanim'));
    });
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const info = handInfo(deal.S);
  const hp = info.hp;
  // Med 11 hp avgjør fordelingen om du kan åpne, så vis regelen om 20 også
  const r20 = hp === 11 && cfg.minOpen === '11' ? ruleOf20(info) : null;
  return (
    <div className="rail">
      <div className="felt" ref={felt}>
        {ORDER.map((s) =>
          deal[s].map((c, i) =>
            s === 'S' ? (
              <div key={`${s}${i}`} ref={(e) => (cards.current[s][i] = e)} className={`cd fc${isRed(c.suit) ? ' r' : ''}`} data-s={SUIT_SYMBOL[c.suit]}>
                <span>{rankLabel(c.rank)}</span>
                <em>{SUIT_SYMBOL[c.suit]}</em>
              </div>
            ) : (
              <div key={`${s}${i}`} ref={(e) => (cards.current[s][i] = e)} className="cd bk" aria-hidden="true" />
            ),
          ),
        )}
        <div className="seat" style={{ left: '50%', top: 'calc(var(--bh) + 6px)', transform: 'translateX(-50%)' }}>Nord · makker</div>
        <div className="seat me" style={{ left: '50%', bottom: 'calc(var(--ch) + 14px)', transform: 'translateX(-50%)' }}>
          Syd · deg{showHp && <span className="hp" title={r20 !== null ? 'Regelen om 20: hp + kortene i de to lengste fargene' : undefined}>{hp} hp{r20 !== null && ` · 20-regel: ${r20}`}</span>}
        </div>
        {children}
      </div>
    </div>
  );
}
