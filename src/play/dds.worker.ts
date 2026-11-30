// Bakgrunnstråd som kjører DDS (double dummy-løseren) uten å fryse appen.
import { Dds, loadDds } from 'bridge-dds';

let dds: Dds | null = null;
const ready = loadDds().then((m) => (dds = new Dds(m)));

self.onmessage = async (e: MessageEvent) => {
  const { id, op, args } = e.data;
  try {
    await ready;
    const d = dds as unknown as Record<string, (...a: unknown[]) => unknown>;
    const result = d[op](...args);
    (self as unknown as Worker).postMessage({ id, result });
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, error: String(err) });
  }
};
