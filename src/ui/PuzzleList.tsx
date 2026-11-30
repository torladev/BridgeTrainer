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
      <p className="empty-h" style={{ margin: '0 0 4px' }}>Du spiller både din hånd og blindemann. Motspillerne spiller perfekt, og du får beskjed med en gang hvis et kort lar dem beite kontrakten.</p>
      <ul className="games">
        {PUZZLES.map((p, i) => (
          <li key={p.id} className="game">
            <div className="gmain">
              <span className="gc">{i + 1}. {p.title}</span>
              <span className="gmeta"><BidText call={p.contract} /> · {p.technique}</span>
              {progress[p.id] && <span className="gstat">{progress[p.id] === 'clean' ? '✓ Løst' : 'Løst med hjelp'}</span>}
            </div>
            <div className="acts"><button className="btn" onClick={() => onOpen(p)}>{progress[p.id] ? 'Prøv igjen' : 'Start'}</button></div>
          </li>
        ))}
      </ul>
    </section>
  );
}
