import { THEMES, type ThemeId } from '../bidding/practice';

export interface Settings {
  help: boolean;
  showHp: boolean;
  zoom: boolean;
  puzzleInstant: boolean;
}
export type Progress = Partial<Record<ThemeId, { n: number; ok: number }>>;

interface Props {
  progress: Progress;
  settings: Settings;
  onSettings: (s: Settings) => void;
  onStart: (t: ThemeId) => void;
  games: number;
  onHistory: () => void;
  puzzles: { solved: number; total: number };
  leads: { n: number; ok: number };
  lessons: { read: number; total: number };
  onGo: (v: 'puzzles' | 'leads' | 'lessons') => void;
}

export function Home({ progress, settings, onSettings, onStart, games, onHistory, puzzles, leads, lessons, onGo }: Props) {
  const total = Object.values(progress).reduce((a, p) => ({ n: a.n + (p?.n ?? 0), ok: a.ok + (p?.ok ?? 0) }), { n: 0, ok: 0 });
  return (
    <section className="view" id="v-home">
      <div className="hero">
        <div>
          <div>
            <h1>Øv på bridge</h1>
            <p>
              Du sitter Syd med en robot som makker. Trykk på et bud for å se hva det betyr før du melder, og spill kortene etterpå.
              {total.n > 0 && ` Så langt har ${total.ok} av ${total.n} bud stemt med systemet.`}
            </p>
          </div>
          <button className="btn brass" onClick={() => onStart('blandet')}>Del ut ny hånd</button>
        </div>
      </div>
      {THEMES.map((t) => {
        const p = progress[t.id];
        const pct = p && p.n ? Math.round((p.ok / p.n) * 100) : 0;
        return (
          <button key={t.id} className="tile" onClick={() => onStart(t.id)}>
            <span className="ic bk" />
            <h3>{t.title}</h3>
            <p>{t.desc}{p?.n ? ` ${p.ok} av ${p.n} riktige.` : ''}</p>
            <span className="meter"><i style={{ width: `${pct}%` }} /></span>
          </button>
        );
      })}
      <button className="tile" onClick={() => onStart('blandet')}>
        <span className="ic bk" />
        <h3>Spill hele spill</h3>
        <p>By og spill kortene. Etterpå ser du hvilke kort som kostet stikk.</p>
      </button>
      <button className="tile" onClick={() => onGo('puzzles')}>
        <span className="ic bk" />
        <h3>Spilleføringsoppgaver</h3>
        <p>Finn planen: trumfe tapere, maske, holde tilbake. {puzzles.solved} av {puzzles.total} løst.</p>
        <span className="meter"><i style={{ width: `${Math.round((puzzles.solved / puzzles.total) * 100)}%` }} /></span>
      </button>
      <button className="tile" onClick={() => onGo('leads')}>
        <span className="ic bk" />
        <h3>Utspill</h3>
        <p>Du har utspillet mot motstandernes kontrakt.{leads.n ? ` ${leads.ok} av ${leads.n} beste utspill.` : ''}</p>
        <span className="meter"><i style={{ width: `${leads.n ? Math.round((leads.ok / leads.n) * 100) : 0}%` }} /></span>
      </button>
      <button className="tile" onClick={() => onGo('lessons')}>
        <span className="ic bk" />
        <h3>Leksjoner</h3>
        <p>Korte leksjoner om bud, spilleplan og utspill. {lessons.read} av {lessons.total} lest.</p>
        <span className="meter"><i style={{ width: `${Math.round((lessons.read / lessons.total) * 100)}%` }} /></span>
      </button>
      <button className="tile" onClick={onHistory}>
        <span className="ic bk" />
        <h3>Tidligere spill</h3>
        <p>{games ? `${games} spill lagret. Se gjennomgangen igjen, eller del et spill.` : 'Spillene du spiller, lagres her.'}</p>
      </button>
      <div className="settings">
        <label>
          <input type="checkbox" id="opt-help" checked={settings.help} onChange={(e) => onSettings({ ...settings, help: e.target.checked })} />
          Forklaring og tilbakemelding underveis
        </label>
        <label>
          <input type="checkbox" id="opt-hp" checked={settings.showHp} onChange={(e) => onSettings({ ...settings, showHp: e.target.checked })} />
          Vis hp for hånden min
        </label>
        <label>
          <input type="checkbox" id="opt-zoom" checked={settings.zoom} onChange={(e) => onSettings({ ...settings, zoom: e.target.checked })} />
          Forstørr fargen før jeg spiller et kort (to trykk)
        </label>
        <label>
          <input type="checkbox" id="opt-instant" checked={settings.puzzleInstant} onChange={(e) => onSettings({ ...settings, puzzleInstant: e.target.checked })} />
          Si fra med en gang når jeg spiller feil i spilleføringsoppgavene
        </label>
      </div>
      <p className="foot">Budsystem: 5-korts major, 1NT 15–17, sterk 2♣, Multi 2♦ – som i Funbridge-innstillingene dine.</p>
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
