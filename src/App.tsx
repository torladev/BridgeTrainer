import { useEffect, useMemo, useRef, useState } from 'react';
import { SEAT_NAME } from './engine/cards';
import { type Call, contract, isFinished, seatAt, toAct } from './engine/auction';
import { explainCall, explainCandidate, shownSoFar } from './bidding/engine';
import { type Session, type ThemeId, themeTitle, makeCall, newDefenceSession, newSession, replay, restoreSession, rewind } from './bidding/practice';
import { Table } from './ui/Table';
import { AuctionBox } from './ui/AuctionBox';
import { BiddingBox } from './ui/BiddingBox';
import { Review } from './ui/Review';
import { Home, type Progress, type Settings } from './ui/Home';
import { BidText, doubledText } from './ui/Bid';
import { usePersisted } from './ui/storage';
import { PlayView } from './ui/PlayView';
import { type PlayState, isOver } from './play/game';
import { type PlayAnalysis, analyse, ddTotal, findSaferPlays } from './play/analysis';
import { tableFor } from './play/table';
import { EMPTY_BOOK, type Mistake, type MistakeBook, addMistakes, answer, bidMistakes, clearMistakes, inOrder, playMistakes, ready, sessionOf, stillWrong } from './ui/mistakes';
import { MistakeList } from './ui/MistakeList';
import { MistakeView } from './ui/MistakeView';
import { History, recordToPbn } from './ui/History';
import { type GameRecord, loadCurrent, saveCurrent, shareText, upsertGame } from './ui/history';
import { useNav } from './ui/nav';
import { dealPbn } from './play/pbn';
import { parseDealPbn } from './play/pbnExport';
import { PuzzleList, type PuzzleProgress } from './ui/PuzzleList';
import { PuzzleView } from './ui/PuzzleView';
import { PUZZLES } from './content/puzzles';
import { LeadView } from './ui/LeadView';
import { LessonList, LessonView } from './ui/Lessons';
import { LESSONS, type Lesson } from './content/lessons';
import { SettingsView } from './ui/SettingsView';
import { DEFAULT_CONFIG, type SystemConfig, cfg, setConfig } from './bidding/config';

const currentConfig = (): SystemConfig => ({ ...cfg });

type Info = { kind: 'call' | 'verdict'; index: number } | null;
const VERDICT = { ok: '✓ Riktig', warn: '! Akseptabelt', bad: '✗ Ikke helt' } as const;

/** Spillet som lå på bordet da appen ble lukket. */
function restoreCurrent(): { session: Session; id: string; live: PlayState | null } | null {
  const g = loadCurrent();
  if (!g) return null;
  try {
    const deal = parseDealPbn(g.deal);
    const session = { ...restoreSession(g.theme, g.seed, deal, g.dealer, g.calls, !!g.opps), retry: g.retry };
    const live = g.plays ? tableFor(session, g.plays) : null;
    return { session, id: g.id, live };
  } catch {
    return null;
  }
}

export default function App() {
  const [screen, go] = useNav();
  const [selected, setSelected] = useState<Call | null>(null);
  const [info, setInfo] = useState<Info>(null);
  // Budene legges på bordet: vent med tilbakemelding og resultat til de har landet
  const [landing, setLanding] = useState(false);
  const [settings, setSettings] = usePersisted<Settings>('bt-settings', { help: true, showHp: true, zoom: true, puzzleInstant: true, defenders: 'middels', opps: true });
  const [system, setSystem] = usePersisted<SystemConfig>('bt-system', { ...DEFAULT_CONFIG });
  // Budsystemet må være satt før noe bud regnes ut
  if (JSON.stringify(system) !== JSON.stringify(currentConfig())) setConfig(system);
  const [saved] = useState(restoreCurrent);
  const [session, setSession] = useState<Session | null>(saved?.session ?? null);
  const [dealKey, setDealKey] = useState(saved?.id ?? '');
  const [anim, setAnim] = useState({ from: saved?.session.auction.calls.length ?? 0, base: 1300 });
  // live: kortene på bordet akkurat nå. play: spillet når det er ferdig og skal gjennomgås.
  const [live, setLive] = useState<PlayState | null>(saved?.live ?? null);
  const [progress, setProgress] = usePersisted<Progress>('bt-progress', {});
  const timer = useRef<number>();
  const [play, setPlay] = useState<PlayState | null>(saved?.live && isOver(saved.live) ? saved.live : null);
  const [playKey, setPlayKey] = useState(0);
  const [analysis, setAnalysis] = useState<PlayAnalysis | null>(null);
  const [games, setGames] = usePersisted<GameRecord[]>('bt-history', []);
  const [shareMsg, setShareMsg] = useState('');
  const [puzzleProgress, setPuzzleProgress] = usePersisted<PuzzleProgress>('bt-puzzles', {});
  const [puzzleKey, setPuzzleKey] = useState(0);
  const [leadStats, setLeadStats] = usePersisted<{ n: number; ok: number }>('bt-leads', { n: 0, ok: 0 });
  const [lessonsRead, setLessonsRead] = usePersisted<{ ids: string[] }>('bt-lessons', { ids: [] });

  const [book, setBook] = usePersisted<MistakeBook>('bt-mistakes', EMPTY_BOOK);
  const [round, setRound] = useState<{ key: number; items: Mistake[] } | null>(null);
  // Første gang: hent feilene i budgivningen fra spillene du alt har i historikken
  useEffect(() => {
    if (book.imported) return;
    const found = games.flatMap((g) => {
      try { return bidMistakes(sessionOf(g), g.date); } catch { return []; }
    });
    setBook((b) => ({ ...addMistakes(b, found), imported: true }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const usable = useMemo(() => book.items.filter(stillWrong), [book.items, system]);
  const due = ready({ ...book, items: usable });
  const unscanned = games.filter((g) => g.plays.length === 52 && !book.scanned.includes(g.id));
  const startMistakes = (all: boolean) => {
    setRound({ key: Date.now(), items: all ? inOrder(usable) : due });
    go({ view: 'mistake' });
  };
  // Finner feil i kortspillet i ett tidligere spill
  const scanNext = useRef<string[]>([]);
  const scanGame = async (): Promise<number | null> => {
    const g = unscanned.find((x) => !scanNext.current.includes(x.id));
    if (!g) return null;
    scanNext.current.push(g.id);
    let found: Mistake[] = [];
    try {
      const s = sessionOf(g);
      const p = tableFor(s, g.plays)!;
      const a = await analyse(p);
      found = playMistakes(s, p, { ...a, safer: await findSaferPlays(p) }, g.date);
    } catch { /* et spill som ikke lar seg lese, hoppes over */ }
    setBook((b) => ({ ...addMistakes(b, found), scanned: [g.id, ...b.scanned].slice(0, 300) }));
    return found.length;
  };

  // Oversikten kaller denne flere ganger på rad og må alltid få den nyeste
  const scanRef = useRef(scanGame);
  scanRef.current = scanGame;

  const openPuzzle = (id: string) => { setPuzzleKey((k) => k + 1); go({ view: 'puzzle', id }); };
  const openLesson = (l: Lesson) => {
    setLessonsRead((r) => (r.ids.includes(l.id) ? r : { ids: [...r.ids, l.id] }));
    go({ view: 'lesson', id: l.id });
  };
  const practice = (target: NonNullable<Lesson['practice']>['target']) => {
    if (target === 'puzzles') go({ view: 'puzzles' });
    else if (target === 'leads') go({ view: 'leads' });
    else start(target);
  };

  // Lagre spillet i historikken når budrunden er ferdig, og igjen når kortene er spilt
  const auctionDone = session ? isFinished(session.auction) : false;
  useEffect(() => {
    if (!session || !dealKey) return;
    saveCurrent({
      id: dealKey, theme: session.theme, seed: session.seed, dealer: session.auction.dealer, deal: dealPbn(session.deal),
      calls: session.auction.calls, plays: live?.plays ?? null, retry: !!session.retry, opps: session.opps,
    });
  }, [session, dealKey, live]);
  // Historikken får med seg uferdige spill etter hvert stikk
  const liveTricks = live ? Math.floor(live.plays.length / 4) : 0;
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
        plays: play?.plays ?? (old?.plays.length === 52 ? old.plays : live?.plays.slice(0, liveTricks * 4) ?? old?.plays ?? []),
        bids: { ok: evs.filter((e) => e.verdict === 'ok').length, n: evs.length },
        opps: session.opps,
      };
      return upsertGame(list, rec);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auctionDone, dealKey, play, liveTricks]);

  // Klare feil i budgivningen legges i bunken din. Når du melder på nytt med fasiten kjent, teller det ikke
  useEffect(() => {
    if (!session || !auctionDone || session.retry) return;
    setBook((b) => addMistakes(b, bidMistakes(session, new Date().toISOString())));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auctionDone, dealKey]);

  const openGame = (g: GameRecord) => {
    const deal = parseDealPbn(g.deal);
    const s = restoreSession(g.theme, g.seed, deal, g.dealer, g.calls, !!g.opps);
    clearTimeout(timer.current);
    setSession(s);
    setDealKey(g.id);
    setSelected(null);
    setInfo(null);
    setAnalysis(null);
    const p = g.plays.length ? tableFor(s, g.plays) : null;
    const over = !!p && isOver(p);
    setLive(p);
    setPlay(over ? p : null);
    setPlayKey((k) => k + 1);
    setShareMsg('');
    go({ view: p && !over ? 'play' : 'review' });
    if (p && over) runAnalysis(p, s, g.id);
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
    // I motspilløvelsen er budrunden ferdig og skal bare leses
    setAnim({ from: s.theme === 'motspill' ? 999 : 0, base: 1300 });
    setSelected(null);
    setInfo(null);
    setLanding(false);
    setLive(null);
    setPlay(null);
    setAnalysis(null);
    setShareMsg('');
    go({ view: 'bid' });
  };

  // Meld på nytt fra et av dine bud, med samme kort (ingen ny utdeling)
  const rewindTo = (index: number) => {
    if (!session) return;
    clearTimeout(timer.current);
    setSession(rewind(session, index));
    setAnim({ from: index, base: 0 });
    setSelected(null);
    setInfo(null);
    setLanding(false);
    setLive(null);
    setPlay(null);
    setAnalysis(null);
    setShareMsg('');
    go({ view: 'bid' });
  };

  const startPlay = () => {
    if (!session) return;
    const table = tableFor(session, []);
    if (!table) return;
    setLive(table);
    setPlay(null);
    setAnalysis(null);
    setPlayKey((k) => k + 1);
    go({ view: 'play' });
  };
  const finishPlay = (p: PlayState) => {
    go({ view: 'review' });
    if (p === play) return; // samme spill som er analysert fra før
    setPlay(p);
    setAnalysis(null);
    runAnalysis(p, session!, dealKey);
  };
  // Analysen kommer først; sikrere spill regnes etterpå og legges til
  const runAnalysis = (p: PlayState, s: Session, id: string) =>
    analyse(p)
      .then((a) => {
        setAnalysis(a);
        return findSaferPlays(p).then((safer) => {
          setAnalysis((cur) => (cur === a ? { ...a, safer } : cur));
          const found = playMistakes(s, p, { ...a, safer }, new Date().toISOString());
          setBook((b) => ({ ...addMistakes(b, found), scanned: [id, ...b.scanned.filter((x) => x !== id)].slice(0, 300) }));
        });
      })
      .catch(() => {});
  // Et ferdig spill fra forrige gang trenger ny analyse
  useEffect(() => {
    if (play && session) runAnalysis(play, session, dealKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const dealing = useRef(false);
  const start = (t: ThemeId) => {
    if (t !== 'motspill') return begin(newSession(t, undefined, settings.opps));
    if (dealing.current) return;
    dealing.current = true;
    newDefenceSession((s) => ddTotal(tableFor(s, [])!))
      .catch(() => newSession('motspill'))
      .then(begin)
      .finally(() => { dealing.current = false; });
  };

  const send = () => {
    if (!session || !selected) return;
    const from = session.auction.calls.length;
    const next = makeCall(session, selected);
    const ev = next.evaluations[from];
    if (!session.retry) setProgress((p) => {
      const cur = p[session.theme] ?? { n: 0, ok: 0 };
      return { ...p, [session.theme]: { n: cur.n + 1, ok: cur.ok + (ev.verdict === 'ok' ? 1 : 0) } };
    });
    setSession(next);
    setAnim({ from, base: 0 });
    setSelected(null);
    setInfo(null);
    const wait = (next.auction.calls.length - from) * 450 + 150;
    clearTimeout(timer.current);
    setLanding(true);
    timer.current = window.setTimeout(() => {
      setLanding(false);
      if (settings.help) setInfo({ kind: 'verdict', index: from });
    }, wait);
  };

  const finished = session ? isFinished(session.auction) : false;
  const final = finished && session ? contract(session.auction) : null;
  const noPlay = finished && !final; // alle passet
  const defence = final?.declarer === 'E' || final?.declarer === 'W';
  // Skjermen kan komme fra tilbake-knappen, så den må passe med spillet vi har nå
  const view = !['bid', 'play', 'review'].includes(screen.view) ? screen.view
    : !session ? 'home'
    : screen.view === 'review' ? (finished ? 'review' : 'bid')
    : live ? 'play' : 'bid';
  const puzzle = PUZZLES.find((p) => p.id === screen.id);
  const lesson = LESSONS.find((l) => l.id === screen.id);
  const unfinished = !!session && !noPlay && !play;
  const myTurn = !!session && !finished && toAct(session.auction) === 'S';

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
    if (finished && !landing) {
      const c = contract(a);
      return (
        <div className="lift">
          <div className="bigc">{c ? <BidText call={c.call} /> : 'Pass'}</div>
          <div>
            <p className="mean">{c ? <>Budrunden er ferdig: <BidText call={c.call} />{doubledText(c.doubled)} av {SEAT_NAME[c.declarer]}</> : 'Alle passet'}</p>
            <p className="why">{defence ? `Spill motspill. Dere trenger ${14 - Number(c!.call[0]) - 6} stikk for å beite kontrakten.` : c ? 'Spill kortene, eller se hvordan budene dine stemte med systemet.' : 'Se hvordan budene dine stemte med systemet.'}</p>
            <div className="acts">
              {!noPlay && <button className="btn brass" onClick={startPlay}>{defence ? 'Spill motspill' : 'Spill kortene'}</button>}
              <button className={`btn${noPlay ? ' brass' : ' ghost'}`} onClick={() => go({ view: 'review' })}>Se gjennomgang</button>
              {noPlay && <button className="btn ghost" onClick={() => start(session.theme)}>Ny hånd</button>}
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
        <button className="logo" onClick={() => go({ view: 'home' })}>BridgeTrainer</button>
        <nav role="tablist" aria-label="Skjermer">
          <button role="tab" aria-selected={!['bid', 'play', 'review'].includes(view)} onClick={() => go({ view: 'home' })}>Hjem</button>
          <button role="tab" aria-selected={view === 'bid' || view === 'play'} disabled={!session} onClick={() => go({ view: live ? 'play' : 'bid' })}>Bord</button>
          <button role="tab" aria-selected={view === 'review'} disabled={!finished} onClick={() => go({ view: 'review' })}>Gjennomgang</button>
        </nav>
      </header>
      <main>
        {view === 'home' && (
          <Home
            progress={progress}
            onStart={start}
            games={games.length}
            resume={unfinished ? () => go({ view: live ? 'play' : 'bid' }) : null}
            onHistory={() => go({ view: 'history' })}
            puzzles={{ solved: PUZZLES.filter((p) => puzzleProgress[p.id] === 'clean').length, total: PUZZLES.length }}
            leads={leadStats}
            lessons={{ read: lessonsRead.ids.length, total: LESSONS.length }}
            onGo={(v) => go({ view: v })}
            mistakes={{ due: due.length, waiting: usable.length - due.length, learned: book.learned.length }}
            onMistakes={() => startMistakes(false)}
          />
        )}
        {view === 'history' && <History games={games} onOpen={openGame} onClear={() => setGames([])} />}
        {view === 'mistakes' && (
          <MistakeList ready={due} waiting={usable.length - due.length} learned={book.learned.length} unscanned={unscanned.length}
            onStart={startMistakes} onScan={() => scanRef.current()} onClear={() => setBook(clearMistakes)} />
        )}
        {view === 'mistake' && (
          <MistakeView key={round?.key ?? 0} items={round?.items ?? due} zoom={settings.zoom} showHp={settings.showHp}
            onAnswer={(id, ok) => setBook((b) => answer(b, id, ok))} onHome={() => go({ view: 'home' })} onNewHand={() => start('blandet')} />
        )}
        {view === 'settings' && <SettingsView settings={settings} onSettings={setSettings} system={system} onSystem={(c) => { setConfig(c); setSystem(c); }} onResetStats={() => { setProgress({}); setLeadStats({ n: 0, ok: 0 }); }} />}
        {view === 'puzzles' && <PuzzleList progress={puzzleProgress} onOpen={(p) => openPuzzle(p.id)} />}
        {view === 'puzzle' && puzzle && (() => {
          const i = PUZZLES.findIndex((x) => x.id === puzzle.id);
          const next = PUZZLES[i + 1];
          return (
            <PuzzleView
              key={puzzleKey}
              puzzle={puzzle}
              onSolved={(id, clean) => setPuzzleProgress((pp) => ({ ...pp, [id]: clean || pp[id] === 'clean' ? 'clean' : 'assisted' }))}
              onBack={() => go({ view: 'puzzles' })}
              onNext={next ? () => openPuzzle(next.id) : null}
              zoom={settings.zoom}
              instant={settings.puzzleInstant}
              number={i + 1}
            />
          );
        })()}
        {view === 'leads' && <LeadView zoom={settings.zoom} onResult={(ok) => setLeadStats((s) => ({ n: s.n + 1, ok: s.ok + (ok ? 1 : 0) }))} />}
        {view === 'lessons' && <LessonList read={lessonsRead.ids} onOpen={openLesson} onPuzzles={() => go({ view: 'puzzles' })} solved={PUZZLES.filter((p) => puzzleProgress[p.id] === 'clean').length} />}
        {view === 'lesson' && lesson && (() => {
          const i = LESSONS.findIndex((x) => x.id === lesson.id);
          const next = LESSONS[i + 1];
          return <LessonView lesson={lesson} onPractice={() => lesson.practice && practice(lesson.practice.target)} onBack={() => go({ view: 'lessons' })} onNext={next ? () => openLesson(next) : null} />;
        })()}
        {view === 'bid' && session && (
          <section className="view" id="v-bid" aria-label={themeTitle(session.theme)}>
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
        {view === 'play' && session && live && (() => {
          const c = contract(session.auction)!;
          return <PlayView key={playKey} initial={live} help={settings.help} contractCall={c.call} doubled={c.doubled} onDone={finishPlay} onProgress={setLive} zoom={settings.zoom} auction={session.auction} defenders={settings.defenders} />;
        })()}
        {view === 'review' && session && (
          <Review session={session} play={play} analysis={analysis} onNew={() => start(session.theme)} onReplay={() => begin(replay(session))} onPlay={live && !isOver(live) ? () => go({ view: 'play' }) : startPlay} onShare={shareCurrent} shareMsg={shareMsg} onRewind={rewindTo} />
        )}
      </main>
    </>
  );
}
