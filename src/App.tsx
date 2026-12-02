import { useEffect, useRef, useState } from 'react';
import { SEAT_NAME } from './engine/cards';
import { type Call, contract, isFinished, seatAt, toAct } from './engine/auction';
import { explainCall, explainCandidate, shownSoFar } from './bidding/engine';
import { type Session, type ThemeId, THEMES, makeCall, newSession, replay, restoreSession, rewind } from './bidding/practice';
import { Table } from './ui/Table';
import { AuctionBox } from './ui/AuctionBox';
import { BiddingBox } from './ui/BiddingBox';
import { Review } from './ui/Review';
import { Home, type Progress, type Settings } from './ui/Home';
import { BidText } from './ui/Bid';
import { usePersisted } from './ui/storage';
import { PlayView } from './ui/PlayView';
import type { PlayState } from './play/game';
import { type PlayAnalysis, analyse, findSaferPlays } from './play/analysis';
import type { Strain } from './engine/cards';
import { History, recordToPbn } from './ui/History';
import { type GameRecord, shareText, upsertGame } from './ui/history';
import { dealPbn } from './play/pbn';
import { parseDealPbn } from './play/pbnExport';
import { PuzzleList, type PuzzleProgress } from './ui/PuzzleList';
import { PuzzleView } from './ui/PuzzleView';
import { PUZZLES, type Puzzle } from './content/puzzles';
import { LeadView } from './ui/LeadView';
import { LessonList, LessonView } from './ui/Lessons';
import { LESSONS, type Lesson } from './content/lessons';
import { SettingsView } from './ui/SettingsView';
import { DEFAULT_CONFIG, type SystemConfig, cfg, setConfig } from './bidding/config';

const currentConfig = (): SystemConfig => ({ ...cfg });

type View = 'home' | 'bid' | 'play' | 'review' | 'history' | 'puzzles' | 'puzzle' | 'leads' | 'lessons' | 'lesson' | 'settings';
type Info = { kind: 'call' | 'verdict'; index: number } | null;
const VERDICT = { ok: '✓ Riktig', warn: '! Akseptabelt', bad: '✗ Ikke helt' } as const;

export default function App() {
  const [view, setView] = useState<View>('home');
  const [session, setSession] = useState<Session | null>(null);
  const [dealKey, setDealKey] = useState('');
  const [anim, setAnim] = useState({ from: 0, base: 1300 });
  const [selected, setSelected] = useState<Call | null>(null);
  const [info, setInfo] = useState<Info>(null);
  const [settings, setSettings] = usePersisted<Settings>('bt-settings', { help: true, showHp: true, zoom: true, puzzleInstant: true, defenders: 'middels' });
  const [system, setSystem] = usePersisted<SystemConfig>('bt-system', { ...DEFAULT_CONFIG });
  // Budsystemet må være satt før noe bud regnes ut
  if (JSON.stringify(system) !== JSON.stringify(currentConfig())) setConfig(system);
  const [progress, setProgress] = usePersisted<Progress>('bt-progress', {});
  const timer = useRef<number>();
  const [play, setPlay] = useState<PlayState | null>(null);
  const [playKey, setPlayKey] = useState(0);
  const [analysis, setAnalysis] = useState<PlayAnalysis | null>(null);
  const [games, setGames] = usePersisted<GameRecord[]>('bt-history', []);
  const [shareMsg, setShareMsg] = useState('');
  const [puzzleProgress, setPuzzleProgress] = usePersisted<PuzzleProgress>('bt-puzzles', {});
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [puzzleKey, setPuzzleKey] = useState(0);
  const [leadStats, setLeadStats] = usePersisted<{ n: number; ok: number }>('bt-leads', { n: 0, ok: 0 });
  const [lessonsRead, setLessonsRead] = usePersisted<{ ids: string[] }>('bt-lessons', { ids: [] });
  const [lesson, setLesson] = useState<Lesson | null>(null);

  const openPuzzle = (p: Puzzle) => { setPuzzle(p); setPuzzleKey((k) => k + 1); setView('puzzle'); };
  const openLesson = (l: Lesson) => {
    setLesson(l);
    setLessonsRead((r) => (r.ids.includes(l.id) ? r : { ids: [...r.ids, l.id] }));
    setView('lesson');
  };
  const practice = (target: NonNullable<Lesson['practice']>['target']) => {
    if (target === 'puzzles') setView('puzzles');
    else if (target === 'leads') setView('leads');
    else start(target);
  };

  // Lagre spillet i historikken når budrunden er ferdig, og igjen når kortene er spilt
  const auctionDone = session ? isFinished(session.auction) : false;
  useEffect(() => {
    if (!session || !auctionDone || !dealKey) return;
    const evs = Object.values(session.evaluations);
    setGames((list) => {
      const old = list.find((g) => g.id === dealKey);
      const rec: GameRecord = {
        id: dealKey,
        date: old?.date ?? new Date().toISOString(),
        theme: session.theme,
        seed: session.seed,
        dealer: session.auction.dealer,
        deal: dealPbn(session.deal),
        calls: session.auction.calls,
        plays: play?.plays ?? old?.plays ?? [],
        bids: { ok: evs.filter((e) => e.verdict === 'ok').length, n: evs.length },
      };
      return upsertGame(list, rec);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auctionDone, dealKey, play]);

  const openGame = (g: GameRecord) => {
    const deal = parseDealPbn(g.deal);
    const s = restoreSession(g.theme, g.seed, deal, g.dealer, g.calls);
    const c = contract(s.auction);
    clearTimeout(timer.current);
    setSession(s);
    setDealKey(g.id);
    setSelected(null);
    setInfo(null);
    setAnalysis(null);
    const p = c && g.plays.length === 52 ? { deal, trump: c.call[1] as Strain, declarer: c.declarer, plays: g.plays } : null;
    setPlay(p);
    setShareMsg('');
    setView('review');
    if (p) runAnalysis(p);
  };

  const shareCurrent = async () => {
    const g = games.find((x) => x.id === dealKey);
    if (!g) return;
    const r = await shareText('Bridgespill fra BridgeTrainer', recordToPbn(g, 1));
    setShareMsg(r === 'copied' ? 'Spillet er kopiert som PBN – lim det inn der du vil.' : r === 'shared' ? 'Spillet er delt.' : 'Kunne ikke dele spillet.');
  };

  const begin = (s: Session) => {
    clearTimeout(timer.current);
    setSession(s);
    setDealKey(`${s.seed}-${Date.now()}`);
    setAnim({ from: 0, base: 1300 });
    setSelected(null);
    setInfo(null);
    setPlay(null);
    setAnalysis(null);
    setShareMsg('');
    setView('bid');
  };

  // Meld på nytt fra et av dine bud, med samme kort (ingen ny utdeling)
  const rewindTo = (index: number) => {
    if (!session) return;
    clearTimeout(timer.current);
    setSession(rewind(session, index));
    setAnim({ from: index, base: 0 });
    setSelected(null);
    setInfo(null);
    setPlay(null);
    setAnalysis(null);
    setShareMsg('');
    setView('bid');
  };

  const startPlay = () => {
    if (!session) return;
    const c = contract(session.auction);
    if (!c) return;
    setPlay(null);
    setAnalysis(null);
    setPlayKey((k) => k + 1);
    setView('play');
  };
  const finishPlay = (p: PlayState) => {
    setPlay(p);
    setAnalysis(null);
    setView('review');
    runAnalysis(p);
  };
  // Analysen kommer først; sikrere spill regnes etterpå og legges til
  const runAnalysis = (p: PlayState) =>
    analyse(p)
      .then((a) => {
        setAnalysis(a);
        return findSaferPlays(p).then((safer) => setAnalysis((cur) => (cur === a ? { ...a, safer } : cur)));
      })
      .catch(() => {});
  const start = (t: ThemeId) => begin(newSession(t));

  const send = () => {
    if (!session || !selected) return;
    const from = session.auction.calls.length;
    const next = makeCall(session, selected);
    const ev = next.evaluations[from];
    setProgress((p) => {
      const cur = p[session.theme] ?? { n: 0, ok: 0 };
      return { ...p, [session.theme]: { n: cur.n + 1, ok: cur.ok + (ev.verdict === 'ok' ? 1 : 0) } };
    });
    setSession(next);
    setAnim({ from, base: 0 });
    setSelected(null);
    setInfo(null);
    const wait = (next.auction.calls.length - from) * 450 + 150;
    clearTimeout(timer.current);
    if (settings.help) timer.current = window.setTimeout(() => setInfo({ kind: 'verdict', index: from }), wait);
  };

  const finished = session ? isFinished(session.auction) : false;
  const myTurn = !!session && !finished && toAct(session.auction) === 'S';
  const theme = THEMES.find((t) => t.id === session?.theme);

  const sheet = () => {
    if (!session) return null;
    const a = session.auction;
    if (selected) {
      const e = explainCandidate(a, selected);
      return (
        <div className="lift">
          <div className={`bigc${selected === 'P' ? ' p' : ''}`}><BidText call={selected} /></div>
          <div>
            {settings.help ? (
              <>
                <p className="mean">{e.meaning}</p>
                <p className="why">{e.detail ?? (e.system ? '' : 'Dette er et vurderingsbud – ingen fast avtale i systemet.')}</p>
                {shownSoFar(a, a.calls.length) && <p className="why shown">{shownSoFar(a, a.calls.length)}</p>}
              </>
            ) : (
              <p className="mean">Vil du melde dette?</p>
            )}
            <div className="acts">
              <button className="btn" onClick={send}>Meld <BidText call={selected} /></button>
              <button className="btn ghost" onClick={() => setSelected(null)}>Angre</button>
            </div>
          </div>
        </div>
      );
    }
    if (info) {
      const call = a.calls[info.index];
      const seat = seatAt(a, info.index);
      const ev = session.evaluations[info.index];
      if (ev && (info.kind === 'verdict' || seat === 'S')) {
        return (
          <div className="lift">
            <div className={`bigc${call === 'P' ? ' p' : ''}`}><BidText call={call} /></div>
            <div>
              <p className="mean"><span className={`tag ${ev.verdict}`}>{VERDICT[ev.verdict]}</span></p>
              <p className="why plain">{ev.text}</p>
              <div className="acts">
                {finished ? (
                  <button className="btn brass" onClick={() => setInfo(null)}>Fortsett</button>
                ) : (
                  <button className="btn" onClick={() => setInfo(null)}>Fortsett</button>
                )}
              </div>
            </div>
          </div>
        );
      }
      const e = explainCall(a, info.index);
      return (
        <div className="lift">
          <div className={`bigc f${call === 'P' ? ' p' : ''}`}><BidText call={call} /></div>
          <div>
            <p className="mean">{SEAT_NAME[seat]}: {e.meaning}</p>
            {e.detail && <p className="why">{e.detail}</p>}
            {shownSoFar(a, info.index) && <p className="why shown">Før budet: {shownSoFar(a, info.index)}</p>}
            <div className="acts"><button className="btn ghost" onClick={() => setInfo(null)}>Lukk</button></div>
          </div>
        </div>
      );
    }
    if (finished) {
      const c = contract(a);
      return (
        <div className="lift">
          <div className="bigc">{c ? <BidText call={c.call} /> : 'Pass'}</div>
          <div>
            <p className="mean">{c ? <>Budrunden er ferdig: <BidText call={c.call} /> av {SEAT_NAME[c.declarer]}</> : 'Alle passet'}</p>
            <p className="why">{c ? 'Spill kortene, eller se hvordan budene dine stemte med systemet.' : 'Se hvordan budene dine stemte med systemet.'}</p>
            <div className="acts">
              {c && <button className="btn brass" onClick={startPlay}>Spill kortene</button>}
              <button className={`btn${c ? ' ghost' : ' brass'}`} onClick={() => setView('review')}>Se gjennomgang</button>
              {(() => {
                const miss = Object.entries(session.evaluations).map(([k, v]) => ({ i: Number(k), v })).filter((x) => x.v.verdict !== 'ok').sort((x, y) => x.i - y.i)[0];
                return miss ? <button className="btn ghost" onClick={() => rewindTo(miss.i)}>Prøv igjen fra <BidText call={a.calls[miss.i]} /></button> : null;
              })()}
            </div>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <>
      <header className="top">
        <button className="logo" onClick={() => setView('home')}>BridgeTrainer</button>
        <nav role="tablist" aria-label="Skjermer">
          <button role="tab" aria-selected={!['bid', 'play', 'review'].includes(view)} onClick={() => setView('home')}>Hjem</button>
          <button role="tab" aria-selected={view === 'bid' || view === 'play'} disabled={!session} onClick={() => setView(play || view === 'play' ? 'play' : 'bid')}>Bord</button>
          <button role="tab" aria-selected={view === 'review'} disabled={!finished} onClick={() => setView('review')}>Gjennomgang</button>
        </nav>
      </header>
      <main>
        {view === 'home' && (
          <Home
            progress={progress}
            onStart={start}
            games={games.length}
            onHistory={() => setView('history')}
            puzzles={{ solved: PUZZLES.filter((p) => puzzleProgress[p.id] === 'clean').length, total: PUZZLES.length }}
            leads={leadStats}
            lessons={{ read: lessonsRead.ids.length, total: LESSONS.length }}
            onGo={(v) => setView(v)}
          />
        )}
        {view === 'history' && <History games={games} onOpen={openGame} onClear={() => setGames([])} />}
        {view === 'settings' && <SettingsView settings={settings} onSettings={setSettings} system={system} onSystem={(c) => { setConfig(c); setSystem(c); }} />}
        {view === 'puzzles' && <PuzzleList progress={puzzleProgress} onOpen={openPuzzle} />}
        {view === 'puzzle' && puzzle && (() => {
          const i = PUZZLES.findIndex((x) => x.id === puzzle.id);
          const next = PUZZLES[i + 1];
          return (
            <PuzzleView
              key={puzzleKey}
              puzzle={puzzle}
              onSolved={(id, clean) => setPuzzleProgress((pp) => ({ ...pp, [id]: clean || pp[id] === 'clean' ? 'clean' : 'assisted' }))}
              onBack={() => setView('puzzles')}
              onNext={next ? () => openPuzzle(next) : null}
              zoom={settings.zoom}
              instant={settings.puzzleInstant}
              number={i + 1}
            />
          );
        })()}
        {view === 'leads' && <LeadView zoom={settings.zoom} onResult={(ok) => setLeadStats((s) => ({ n: s.n + 1, ok: s.ok + (ok ? 1 : 0) }))} />}
        {view === 'lessons' && <LessonList read={lessonsRead.ids} onOpen={openLesson} onPuzzles={() => setView('puzzles')} solved={PUZZLES.filter((p) => puzzleProgress[p.id] === 'clean').length} />}
        {view === 'lesson' && lesson && (() => {
          const i = LESSONS.findIndex((x) => x.id === lesson.id);
          const next = LESSONS[i + 1];
          return <LessonView lesson={lesson} onPractice={() => lesson.practice && practice(lesson.practice.target)} onBack={() => setView('lessons')} onNext={next ? () => openLesson(next) : null} />;
        })()}
        {view === 'bid' && session && (
          <section className="view" id="v-bid" aria-label={theme?.title}>
            <Table deal={session.deal} dealKey={dealKey} showHp={settings.showHp}>
              <AuctionBox
                auction={session.auction}
                animateFrom={anim.from}
                baseDelay={anim.base}
                evaluations={settings.help || finished ? session.evaluations : {}}
                onTap={(i) => { setSelected(null); setInfo({ kind: 'call', index: i }); }}
              />
              <div className="sheet" style={{ bottom: 'calc(var(--ch) + 40px)' }}>{sheet()}</div>
            </Table>
            <BiddingBox auction={session.auction} active={myTurn} selected={selected} onSelect={(c) => { setInfo(null); setSelected(c); }} />
          </section>
        )}
        {view === 'play' && session && contract(session.auction) && (() => {
          const c = contract(session.auction)!;
          const initial: PlayState = { deal: session.deal, trump: c.call[1] as Strain, declarer: c.declarer, plays: [] };
          return <PlayView key={playKey} initial={initial} help={settings.help} contractCall={c.call} onDone={finishPlay} zoom={settings.zoom} auction={session.auction} defenders={settings.defenders} />;
        })()}
        {view === 'review' && session && (
          <Review session={session} play={play} analysis={analysis} onNew={() => start(session.theme)} onReplay={() => begin(replay(session))} onPlay={startPlay} onShare={shareCurrent} shareMsg={shareMsg} onRewind={rewindTo} />
        )}
      </main>
    </>
  );
}
