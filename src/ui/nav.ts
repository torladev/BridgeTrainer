// Navigasjon som følger nettleserens historikk, så tilbake-knappen på mobilen går til forrige skjerm.
import { useCallback, useEffect, useState } from 'react';

export type View = 'home' | 'bid' | 'play' | 'review' | 'history' | 'puzzles' | 'puzzle' | 'leads' | 'lessons' | 'lesson' | 'settings' | 'mistakes' | 'mistake';
export interface Screen {
  view: View;
  /** Hvilken oppgave eller leksjon som er åpen. */
  id?: string;
}

const LEVEL: Record<View, number> = {
  home: 0, bid: 1, play: 1, history: 1, puzzles: 1, leads: 1, lessons: 1, settings: 1, mistakes: 1, mistake: 2, review: 2, puzzle: 2, lesson: 2,
};
const HOME: Screen = { view: 'home' };

/** Skjermene under den nye: tilbake skal gå oppover, aldri mellom to skjermer på samme nivå. */
export function nextStack(stack: Screen[], to: Screen): Screen[] {
  return [...stack.filter((s) => LEVEL[s.view] < LEVEL[to.view]), to];
}

interface Entry { stack: Screen[]; overlay?: boolean }

// Historikken er felles for hele siden, så tilstanden ligger her og ikke i en komponent
let desired: Entry = { stack: [HOME] };
let going = false; // venter på popstate etter history.go()
let closeOverlay: (() => void) | null = null;
const listeners = new Set<(s: Screen) => void>();

const depth = (e: Entry) => e.stack.length + (e.overlay ? 1 : 0);
const read = (): Entry | null => {
  const s = window.history.state as Entry | null;
  return Array.isArray(s?.stack) && s.stack.length > 0 && s.stack.every((x) => x.view in LEVEL) ? s : null;
};
const top = (e: Entry) => e.stack[e.stack.length - 1];

/** Får nettleserens historikk til å stemme med det vi vil vise. */
function sync() {
  if (going) return;
  const actual = depth(read() ?? { stack: [HOME] });
  const want = depth(desired);
  if (want < actual) {
    going = true;
    window.history.go(want - actual);
    return;
  }
  if (want === actual) window.history.replaceState(desired, '');
  for (let d = actual + 1; d <= want; d++)
    window.history.pushState(d === want ? desired : { stack: desired.stack.slice(0, d) }, '');
}

function onPop() {
  if (going) {
    going = false;
    sync();
    return;
  }
  const e = read() ?? { stack: [HOME] };
  if (closeOverlay && depth(e) < depth(desired)) {
    const close = closeOverlay;
    closeOverlay = null;
    close();
  }
  desired = { stack: e.stack };
  if (e.overlay) sync(); // «frem» til et vindu som er lukket
  listeners.forEach((l) => l(top(desired)));
}

export function useNav(): [Screen, (to: Screen) => void] {
  const [screen, setScreen] = useState<Screen>(() => {
    desired = { stack: read()?.stack ?? [HOME] };
    return top(desired);
  });
  useEffect(() => {
    sync();
    listeners.add(setScreen);
    window.addEventListener('popstate', onPop);
    return () => {
      listeners.delete(setScreen);
      window.removeEventListener('popstate', onPop);
    };
  }, []);
  const go = useCallback((to: Screen) => {
    desired = { stack: nextStack(desired.stack, to) };
    closeOverlay = null;
    sync();
    setScreen(to);
  }, []);
  return [screen, go];
}

/** Et vindu over skjermen: tilbake-knappen lukker vinduet i stedet for å forlate skjermen. */
export function useBackCloses(onClose: () => void) {
  useEffect(() => {
    closeOverlay = onClose;
    desired = { stack: desired.stack, overlay: true };
    sync();
    return () => {
      if (closeOverlay !== onClose) return; // allerede lukket med tilbake, eller vi har gått til en ny skjerm
      closeOverlay = null;
      desired = { stack: desired.stack };
      sync();
    };
    // Bare når vinduet åpnes og lukkes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
