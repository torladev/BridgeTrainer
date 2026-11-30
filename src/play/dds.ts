// Asynkron tilgang til DDS. Kjører i en bakgrunnstråd, eller i hovedtråden hvis det ikke går.
import type { DdTableResults, FutureTricks, SolvedPlay } from 'bridge-dds';
import DdsWorker from './dds.worker?worker&inline';

type Op = 'CalcDDTablePBN' | 'SolveBoardPBN' | 'AnalysePlayPBN';

let worker: Worker | null = null;
let failed = false;
let seq = 0;
const pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: unknown) => void }>();

function getWorker(): Worker | null {
  if (worker || failed) return worker;
  try {
    worker = new DdsWorker();
    worker.onmessage = (e) => {
      const p = pending.get(e.data.id);
      if (!p) return;
      pending.delete(e.data.id);
      if (e.data.error) p.reject(new Error(e.data.error));
      else p.resolve(e.data.result);
    };
    worker.onerror = () => {
      failed = true;
      worker = null;
      for (const p of pending.values()) p.reject(new Error('worker'));
      pending.clear();
    };
  } catch {
    failed = true;
  }
  return worker;
}

let direct: Promise<Record<Op, (...a: unknown[]) => unknown>> | null = null;
async function callDirect(op: Op, args: unknown[]) {
  if (!direct)
    direct = import('bridge-dds').then(async ({ Dds, loadDds }) => new Dds(await loadDds()) as unknown as Record<Op, (...a: unknown[]) => unknown>);
  const d = await direct;
  return d[op](...args);
}

async function call<T>(op: Op, ...args: unknown[]): Promise<T> {
  const w = getWorker();
  if (w) {
    try {
      return await new Promise<T>((resolve, reject) => {
        const id = ++seq;
        pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
        w.postMessage({ id, op, args });
      });
    } catch {
      /* faller tilbake til hovedtråden */
    }
  }
  return (await callDirect(op, args)) as T;
}

export const ddTable = (pbn: string) => call<DdTableResults>('CalcDDTablePBN', { cards: pbn });
export const solveBoard = (pos: { trump: number; first: number; currentTrickSuit: number[]; currentTrickRank: number[]; remainCards: string }) =>
  call<FutureTricks>('SolveBoardPBN', pos, -1, 3, 1);
export const analysePlay = (pos: { trump: number; first: number; currentTrickSuit: number[]; currentTrickRank: number[]; remainCards: string }, cards: string) =>
  call<SolvedPlay>('AnalysePlayPBN', pos, { cards });
