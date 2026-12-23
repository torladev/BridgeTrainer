/** Stikktavle: hvor mange stikk dere og motspillet har tatt, og om kontrakten står eller går bet. */
export function Scoreboard({ ns, ew, need, defending = false }: { ns: number; ew: number; need: number; defending?: boolean }) {
  if (defending) return <DefenceBoard ns={ns} ew={ew} need={need} />;
  const limit = 13 - need; // så mange stikk motspillet kan ta uten at kontrakten går bet
  const made = ns >= need;
  const down = ew > limit;
  let state: string;
  let cls = '';
  if (made) {
    state = ns > need ? `✓ Kontrakten står, +${ns - need}` : '✓ Kontrakten står';
    cls = 'ok';
  } else if (down) {
    state = `✗ Kontrakten går bet – de har tatt for mange stikk (${ew - limit} bet)`;
    cls = 'bad';
  } else {
    const left = limit - ew;
    state = `Dere trenger ${need - ns} til · de kan ta ${left} til`;
  }
  return (
    <div className="sb" aria-label={`Dere ${ns} stikk, de ${ew} stikk. ${state}`}>
      <div className="sbrow">
        <div className={`sbx${made ? ' ok' : ''}`}>
          <b>{ns}</b>
          <small>Dere<br />trenger {need}</small>
        </div>
        <div className={`sbx${down ? ' bad' : ''}`}>
          <b>{ew}</b>
          <small>De<br />maks {limit}</small>
        </div>
      </div>
      <p className={`sbstate ${cls}`}>{state}</p>
    </div>
  );
}

/** Stikktavle i motspill: hvor mange stikk dere trenger for å beite kontrakten. */
function DefenceBoard({ ns, ew, need }: { ns: number; ew: number; need: number }) {
  const target = 14 - need;
  const beaten = ns >= target;
  const made = ew >= need;
  const state = beaten
    ? `✓ Kontrakten går bet (${ns - target + 1})`
    : made
      ? `✗ Kontrakten står${ew > need ? `, +${ew - need}` : ''}`
      : `Dere trenger ${target - ns} til · de trenger ${need - ew} til`;
  return (
    <div className="sb" aria-label={`Dere ${ns} stikk, de ${ew} stikk. ${state}`}>
      <div className="sbrow">
        <div className={`sbx${beaten ? ' ok' : ''}`}>
          <b>{ns}</b>
          <small>Dere<br />beiter på {target}</small>
        </div>
        <div className={`sbx${made ? ' bad' : ''}`}>
          <b>{ew}</b>
          <small>De<br />trenger {need}</small>
        </div>
      </div>
      <p className={`sbstate ${beaten ? 'ok' : made ? 'bad' : ''}`}>{state}</p>
    </div>
  );
}
