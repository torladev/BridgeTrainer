// Spillhistorikk lagret på enheten. Vi lagrer bare kortene og budene; vurderinger og analyse regnes ut på nytt.
import type { Seat } from '../engine/cards';
import type { Call } from '../engine/auction';
import type { ThemeId } from '../bidding/practice';
import type { PlayedCard } from '../play/pbn';

export interface GameRecord {
  id: string;
  date: string; // ISO
  theme: ThemeId;
  seed: number;
  dealer: Seat;
  deal: string; // PBN
  calls: Call[];
  plays: PlayedCard[];
  /** Antall av dine bud som stemte, og totalt. */
  bids: { ok: number; n: number };
  /** Motstanderne meldte. Mangler i eldre spill, der de alltid passet. */
  opps?: boolean;
}

export const MAX_GAMES = 100;

export function upsertGame(list: GameRecord[], g: GameRecord): GameRecord[] {
  if (list.some((x) => x.id === g.id)) return list.map((x) => (x.id === g.id ? g : x));
  return [g, ...list].slice(0, MAX_GAMES);
}

/** Spillet som ligger på bordet nå. Lagres for hvert kort, så ingenting går tapt når siden lukkes. */
export interface CurrentGame {
  id: string;
  theme: ThemeId;
  seed: number;
  dealer: Seat;
  deal: string; // PBN
  calls: Call[];
  /** Kortene som er spilt, eller null når kortspillet ikke har begynt. */
  plays: PlayedCard[] | null;
  retry: boolean;
  opps?: boolean;
}

const CURRENT = 'bt-current';

export function loadCurrent(): CurrentGame | null {
  try {
    return JSON.parse(localStorage.getItem(CURRENT) ?? 'null');
  } catch {
    return null;
  }
}

export function saveCurrent(g: CurrentGame) {
  try {
    localStorage.setItem(CURRENT, JSON.stringify(g));
  } catch {
    /* lagring er ikke tilgjengelig */
  }
}

/** Deler teksten med telefonens delingsmeny, eller kopierer den. Returnerer hva som skjedde. */
export async function shareText(title: string, text: string): Promise<'shared' | 'copied' | 'failed'> {
  try {
    if (navigator.share) {
      await navigator.share({ title, text });
      return 'shared';
    }
  } catch (e) {
    if ((e as Error).name === 'AbortError') return 'failed';
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}

export function downloadText(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
