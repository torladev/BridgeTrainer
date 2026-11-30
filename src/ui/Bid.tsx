import { type Call, callLabel } from '../engine/auction';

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
