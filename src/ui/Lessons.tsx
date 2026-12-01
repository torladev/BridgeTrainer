import { LESSONS, type Lesson } from '../content/lessons';
import { PUZZLES } from '../content/puzzles';

const SUITS = ['♠', '♥', '♦', '♣'];

function HandLine({ hand, caption }: { hand: string; caption: string }) {
  return (
    <figure className="lhand">
      <div className="lcards">
        {hand.split('.').map((cards, i) => (
          <span key={i} className={i === 1 || i === 2 ? 'red' : ''}>{SUITS[i]} {cards || '–'}</span>
        ))}
      </div>
      <figcaption>{caption}</figcaption>
    </figure>
  );
}

export function LessonList({ read, onOpen, onPuzzles, solved }: { read: string[]; onOpen: (l: Lesson) => void; onPuzzles: () => void; solved: number }) {
  return (
    <section className="view" id="v-history">
      <div className="hh"><h1>Leksjoner</h1></div>
      <ul className="games">
        {LESSONS.map((l, i) => (
          <li key={l.id} className="game">
            <div className="gmain">
              <span className="gc">{i + 1}. {l.title}{read.includes(l.id) && <small> ✓ lest</small>}</span>
              <span className="gmeta">{l.summary}</span>
            </div>
            <div className="acts"><button className="btn" onClick={() => onOpen(l)}>Les</button></div>
          </li>
        ))}
      </ul>
      <p className="foot">Når du har lest om spilleføring, kan du prøve <button className="linkish" onClick={onPuzzles}>spilleføringsoppgavene</button> ({solved} av {PUZZLES.length} løst).</p>
    </section>
  );
}

export function LessonView({ lesson, onPractice, onBack, onNext }: { lesson: Lesson; onPractice: () => void; onBack: () => void; onNext: (() => void) | null }) {
  return (
    <section className="view" id="v-lesson">
      <article className="lesson">
        <h1>{lesson.title}</h1>
        {lesson.blocks.map((b, i) =>
          'p' in b ? <p key={i}>{b.p}</p> :
          'h' in b ? <h2 key={i}>{b.h}</h2> :
          'hand' in b ? <HandLine key={i} hand={b.hand} caption={b.caption} /> :
          <p key={i} className="ltip">{b.tip}</p>,
        )}
        <div className="acts" style={{ marginTop: 18 }}>
          {lesson.practice && <button className="btn brass" onClick={onPractice}>{lesson.practice.label}</button>}
          {onNext && <button className="btn" onClick={onNext}>Neste leksjon</button>}
          <button className="btn ghost" onClick={onBack}>Alle leksjoner</button>
        </div>
      </article>
    </section>
  );
}
