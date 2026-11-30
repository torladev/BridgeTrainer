import { useRef, useState } from 'react';
import { SEAT_NAME } from './engine/cards';
import { type Call, contract, isFinished, seatAt, toAct } from './engine/auction';
import { explainCall, explainCandidate } from './bidding/engine';
import { type Session, type ThemeId, THEMES, makeCall, newSession, replay } from './bidding/practice';
import { Table } from './ui/Table';
import { AuctionBox } from './ui/AuctionBox';
import { BiddingBox } from './ui/BiddingBox';
import { Review } from './ui/Review';
import { Home, type Progress, type Settings } from './ui/Home';
import { BidText } from './ui/Bid';
import { usePersisted } from './ui/storage';
import { PlayView } from './ui/PlayView';
import type { PlayState } from './play/game';
import { type PlayAnalysis, analyse } from './play/analysis';
import type { Strain } from './engine/cards';

type View = 'home' | 'bid' | 'play' | 'review';
type Info = { kind: 'call' | 'verdict'; index: number } | null;
const VERDICT = { ok: '✓ Riktig', warn: '! Akseptabelt', bad: '✗ Ikke helt' } as const;

export default function App() {
  const [view, setView] = useState<View>('home');
  const [session, setSession] = useState<Session | null>(null);
  const [dealKey, setDealKey] = useState('');
  const [anim, setAnim] = useState({ from: 0, base: 1300 });
  const [selected, setSelected] = useState<Call | null>(null);
  const [info, setInfo] = useState<Info>(null);
  const [settings, setSettings] = usePersisted<Settings>('bt-settings', { help: true, showHp: true });
  const [progress, setProgress] = usePersisted<Progress>('bt-progress', {});
  const timer = useRef<number>();
  const [play, setPlay] = useState<PlayState | null>(null);
  const [playKey, setPlayKey] = useState(0);
  const [analysis, setAnalysis] = useState<PlayAnalysis | null>(null);

  const begin = (s: Session) => {
    clearTimeout(timer.current);
    setSession(s);
    setDealKey(`${s.seed}-${Date.now()}`);
    setAnim({ from: 0, base: 1300 });
    setSelected(null);
    setInfo(null);
    setPlay(null);
    setAnalysis(null);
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
    analyse(p).then(setAnalysis).catch(() => {});
  };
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
          <button role="tab" aria-selected={view === 'home'} onClick={() => setView('home')}>Hjem</button>
          <button role="tab" aria-selected={view === 'bid' || view === 'play'} disabled={!session} onClick={() => setView(play || view === 'play' ? 'play' : 'bid')}>Bord</button>
          <button role="tab" aria-selected={view === 'review'} disabled={!finished} onClick={() => setView('review')}>Gjennomgang</button>
        </nav>
      </header>
      <main>
        {view === 'home' && <Home progress={progress} settings={settings} onSettings={setSettings} onStart={start} />}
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
          return <PlayView key={playKey} initial={initial} help={settings.help} contractCall={c.call} onDone={finishPlay} />;
        })()}
        {view === 'review' && session && (
          <Review session={session} play={play} analysis={analysis} onNew={() => start(session.theme)} onReplay={() => begin(replay(session))} onPlay={startPlay} />
        )}
      </main>
    </>
  );
}
