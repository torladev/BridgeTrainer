import { PUZZLES, type Puzzle } from '../content/puzzles';
import { BidText } from './Bid';

export type PuzzleProgress = Record<string, 'clean' | 'assisted'>;

/** Oversikt over spilleføringsoppgavene, med teknikk og status. */
export function PuzzleList({ progress, onOpen }: { progress: PuzzleProgress; onOpen: (p: Puzzle) => void }) {
  const solved = PUZZLES.filter((p) => progress[p.id] === 'clean').length;
  return (
    <section className="view" id="v-history">
      <div className="hh">
        <h1>Spilleføringsoppgaver</h1>
        <span className="tag ok">{solved} av {PUZZLES.length} løst</span>
      </div>
      <p className="empty-h" style={{ margin: '0 0 4px' }}>Du spiller både din hånd og blindemann, og motspillerne spiller perfekt. Hva oppgaven handler om, ser du først når du har løst den.</p>
      <ul className="games">
        {PUZZLES.map((p, i) => (
          <li key={p.id} className="game">
            <div className="gmain">
              <span className="gc">Oppgave {i + 1} · <BidText call={p.contract} /></span>
              <span className="gmeta">{progress[p.id] ? `${p.title} (${p.technique.toLowerCase()})` : 'Teknikken vises når du har løst oppgaven.'}</span>
              {progress[p.id] && <span className="gstat">{progress[p.id] === 'clean' ? '✓ Løst' : 'Løst med hjelp'}</span>}
            </div>
            <div className="acts"><button className="btn" onClick={() => onOpen(p)}>{progress[p.id] ? 'Prøv igjen' : 'Start'}</button></div>
          </li>
        ))}
      </ul>
    </section>
  );
}
