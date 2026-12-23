import { type Call, callLabel } from '../engine/auction';

export const doubledText = (d: '' | 'X' | 'XX') => (d === 'X' ? ' doblet' : d === 'XX' ? ' redoblet' : '');

/** Viser et bud med rød farge på ♥ og ♦. */
export function BidText({ call }: { call: Call }) {
  const label = callLabel(call);
  if (!/[♥♦]/.test(label)) return <span className="bt">{label}</span>;
  return (
    <span className="bt">
      {label[0]}
      <span className="red">{label.slice(1)}</span>
    </span>
  );
}
