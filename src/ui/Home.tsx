import type { DefenderLevel } from '../play/defense';
import { DEFENCE_THEME, THEMES, type ThemeId } from '../bidding/practice';

export interface Settings {
  help: boolean;
  showHp: boolean;
  zoom: boolean;
  puzzleInstant: boolean;
  defenders: DefenderLevel;
  /** Motstanderne melder. Av: de passer alltid. */
  opps: boolean;
}
export type Progress = Partial<Record<ThemeId, { n: number; ok: number }>>;

interface Props {
  progress: Progress;
  onStart: (t: ThemeId) => void;
  /** Fortsett spillet som ligger på bordet, eller null når det ikke er noe å fortsette på. */
  resume: (() => void) | null;
  games: number;
  onHistory: () => void;
  puzzles: { solved: number; total: number };
  leads: { n: number; ok: number };
  lessons: { read: number; total: number };
  onGo: (v: 'puzzles' | 'leads' | 'lessons' | 'settings' | 'mistakes') => void;
  mistakes: { due: number; waiting: number; learned: number };
  onMistakes: () => void;
}

/** Hvor mange av hvor mange, med strek. Tom før du har begynt. */
function Score({ done, of, unit }: { done: number; of: number; unit: string }) {
  if (!of) return null;
  return (
    <span className="score">
      <small>{done} av {of} {unit}</small>
      <span className="meter"><i style={{ width: `${Math.round((done / of) * 100)}%` }} /></span>
    </span>
  );
}

function Tile({ title, desc, onClick, children }: { title: string; desc: string; onClick: () => void; children?: React.ReactNode }) {
  return (
    <button className="tile" onClick={onClick}>
      <h3>{title}</h3>
      <p>{desc}</p>
      {children}
    </button>
  );
}

export function Home({ progress, onStart, resume, games, onHistory, puzzles, leads, lessons, onGo, mistakes, onMistakes }: Props) {
  const total = Object.values(progress).reduce((a, p) => ({ n: a.n + (p?.n ?? 0), ok: a.ok + (p?.ok ?? 0) }), { n: 0, ok: 0 });
  return (
    <section className="view" id="v-home">
      <div className="hero">
        <div>
          <div>
            <h1>Øv på bridge</h1>
            <p>
              By og spill en hel hånd med en robot som makker, og se gjennomgangen etterpå.
              {total.n > 0 && ` Så langt har ${total.ok} av ${total.n} bud stemt med systemet.`}
            </p>
          </div>
          <div className="acts">
            {resume && <button className="btn brass" onClick={resume}>Fortsett spillet</button>}
            <button className={`btn ${resume ? 'onfelt' : 'brass'}`} onClick={() => onStart('blandet')}>Del ut ny hånd</button>
            {mistakes.due > 0 && <button className="btn onfelt" onClick={onMistakes}>Øv på {mistakes.due} feil</button>}
          </div>
        </div>
      </div>

      <div className="group">
        <h2><span aria-hidden="true">♠</span> By</h2>
        {THEMES.filter((t) => t.id !== 'blandet').map((t) => (
          <Tile key={t.id} title={t.title} desc={t.desc} onClick={() => onStart(t.id)}>
            <Score done={progress[t.id]?.ok ?? 0} of={progress[t.id]?.n ?? 0} unit="riktige" />
          </Tile>
        ))}
      </div>

      <div className="group">
        <h2><span className="red" aria-hidden="true">♥</span> Spill</h2>
        <Tile title={DEFENCE_THEME.title} desc={DEFENCE_THEME.desc} onClick={() => onStart('motspill')} />
        <Tile title="Spilleføring" desc="Oppgaver der du finner planen." onClick={() => onGo('puzzles')}>
          <Score done={puzzles.solved} of={puzzles.total} unit="løst" />
        </Tile>
        <Tile title="Utspill" desc="Velg det første kortet i motspill." onClick={() => onGo('leads')}>
          <Score done={leads.ok} of={leads.n} unit="beste utspill" />
        </Tile>
      </div>

      <div className="group">
        <h2><span className="red" aria-hidden="true">♦</span> Lær</h2>
        <Tile title="Feilene dine" desc={mistakes.due ? 'Møt igjen stillingene der du meldte eller spilte feil.' : mistakes.waiting ? 'Ingen å øve på nå. Noen kommer tilbake en annen dag.' : 'Feil du gjør, samles her så du kan prøve igjen.'} onClick={() => onGo('mistakes')}>
          <Score done={mistakes.learned} of={mistakes.learned + mistakes.due + mistakes.waiting} unit="lært" />
        </Tile>
        <Tile title="Leksjoner" desc="Bud, spilleplan og utspill." onClick={() => onGo('lessons')}>
          <Score done={lessons.read} of={lessons.total} unit="lest" />
        </Tile>
        <Tile title="Tidligere spill" desc={games ? `${games} spill med gjennomgang.` : 'Spillene dine lagres her.'} onClick={onHistory} />
      </div>

      <div className="homefoot">
        <button className="btn ghost" onClick={() => onGo('settings')}>Innstillinger</button>
        <p className="foot">Budsystem: 5-korts major, 1NT 15–17, sterk 2♣ og Multi 2♦ – som i Funbridge.</p>
      </div>
      <details className="about">
        <summary>Om appen</summary>
        <p>
          BridgeTrainer er laget for å øve på bridge alene. Analysen av spillet bruker DDS (Double Dummy Solver)
          av Bo Haglund og Soren Hein, via <a href="https://github.com/bookchris/bridge-dds-js">bridge-dds</a> av
          Christopher Book, begge med Apache-lisens 2.0.
        </p>
        <p><a href="THIRD_PARTY_LICENSES.txt">Se lisenser for tredjeparts kode</a></p>
      </details>
    </section>
  );
}
