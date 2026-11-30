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
}

export const MAX_GAMES = 100;

export function upsertGame(list: GameRecord[], g: GameRecord): GameRecord[] {
  const rest = list.filter((x) => x.id !== g.id);
  return [g, ...rest].slice(0, MAX_GAMES);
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
