import { useEffect, useRef, useState } from 'react';
import type { Mistake } from './mistakes';

interface Props {
  ready: Mistake[];
  waiting: number;
  learned: number;
  /** Ferdigspilte spill i historikken der kortene ikke er sjekket ennå. */
  unscanned: number;
  onStart: (all: boolean) => void;
  /** Sjekker ett spill til. Svarer hvor mange feil som ble funnet, eller null når det ikke er flere. */
  onScan: () => Promise<number | null>;
  onClear: () => void;
}

const SCAN = 10;
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Oversikt over feilene dine: hvor mange som er klare, og hvor mange du har lært av. */
export function MistakeList({ ready, waiting, learned, unscanned, onStart, onScan, onClear }: Props) {
  const [scan, setScan] = useState<{ done: number; of: number; found: number; busy: boolean } | null>(null);
  const [confirm, setConfirm] = useState(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const bids = ready.filter((x) => x.kind === 'bid').length;
  const plays = ready.length - bids;

  const run = async () => {
    const of = Math.min(SCAN, unscanned);
    let found = 0;
    setScan({ done: 0, of, found, busy: true });
    for (let i = 0; i < of && alive.current; i++) {
      const n = await onScan();
      if (n === null || !alive.current) break;
      found += n;
      setScan({ done: i + 1, of, found, busy: i + 1 < of });
    }
    if (alive.current) setScan((s) => s && { ...s, busy: false });
  };

  return (
    <section className="view" id="v-history">
      <div className="hh">
        <h1>Feilene dine</h1>
        {learned > 0 && <span className="tag ok">{learned} lært</span>}
      </div>
      <p className="empty-h" style={{ margin: 0 }}>
        Her møter du igjen stillinger der du meldte eller spilte feil. Når du har svart riktig to ganger, på to forskjellige dager, er feilen lært og forsvinner herfra.
      </p>
      <div className="game">
        <div className="gmain">
          <span className="gc">{ready.length ? `${count(ready.length, 'feil', 'feil')} å øve på nå` : 'Ingen feil å øve på nå'}</span>
          <span className="gmeta">
            {ready.length
              ? [bids && `${bids} i budgivningen`, plays && `${plays} i kortspillet`].filter(Boolean).join(' og ')
              : waiting ? '' : 'Spill noen hender, så samles feilene dine her.'}
            {waiting > 0 && `${ready.length ? ' · ' : ''}${waiting} kommer tilbake senere`}
          </span>
        </div>
        <div className="acts">
          {ready.length > 0 && <button className="btn brass" onClick={() => onStart(false)}>Begynn</button>}
          {ready.length === 0 && waiting > 0 && <button className="btn ghost" onClick={() => onStart(true)}>Øv på dem likevel</button>}
        </div>
      </div>
      {(unscanned > 0 || scan) && (
        <div className="game">
          <div className="gmain">
            <span className="gc">Finn spillefeil i tidligere spill</span>
            <span className="gmeta" role="status">
              {scan
                ? `${scan.busy ? 'Sjekker' : 'Ferdig'}: ${scan.done} av ${scan.of} spill, ${count(scan.found, 'feil', 'feil')} funnet.`
                : `${count(unscanned, 'spill', 'spill')} er ikke sjekket ennå.`}
            </span>
          </div>
          <div className="acts">
            {unscanned > 0 && <button className="btn" disabled={scan?.busy} onClick={run}>{scan?.busy ? 'Sjekker …' : unscanned > SCAN ? `Sjekk de ${SCAN} siste` : 'Sjekk dem'}</button>}
          </div>
        </div>
      )}
      {ready.length + waiting > 0 && (
        <div className="acts">
          {confirm ? (
            <>
              <button className="btn" style={{ background: 'var(--bad)' }} onClick={() => { onClear(); setConfirm(false); }}>Ja, fjern alle</button>
              <button className="btn ghost" onClick={() => setConfirm(false)}>Avbryt</button>
            </>
          ) : (
            <button className="btn ghost" onClick={() => setConfirm(true)}>Fjern alle feilene</button>
          )}
        </div>
      )}
    </section>
  );
}
