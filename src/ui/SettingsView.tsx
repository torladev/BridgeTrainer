import { useState } from 'react';
import { DEFAULT_CONFIG, type SystemConfig } from '../bidding/config';
import { DEFENDER_LEVELS } from '../play/defense';
import type { Settings } from './Home';

interface Props {
  settings: Settings;
  onSettings: (s: Settings) => void;
  system: SystemConfig;
  onSystem: (c: SystemConfig) => void;
  onResetStats: () => void;
}

function Choice<T extends string>({ name, value, options, onChange }: { name: string; value: T; options: { id: T; title: string; desc?: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="choice" role="radiogroup" aria-label={name}>
      {options.map((o) => (
        <label key={o.id} className={value === o.id ? 'on' : ''}>
          <input type="radio" name={name} checked={value === o.id} onChange={() => onChange(o.id)} />
          <span><b>{o.title}</b>{o.desc && <small>{o.desc}</small>}</span>
        </label>
      ))}
    </div>
  );
}

function Toggle({ id, label, desc, checked, onChange }: { id: string; label: string; desc?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="toggle" htmlFor={id}>
      <input type="checkbox" id={id} checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span><b>{label}</b>{desc && <small>{desc}</small>}</span>
    </label>
  );
}

/** Innstillinger: motstandere, budsystem og hjelp. */
export function SettingsView({ settings, onSettings, system, onSystem, onResetStats }: Props) {
  const [reset, setReset] = useState<'ask' | 'done' | null>(null);
  const set = (c: Partial<SystemConfig>) => onSystem({ ...system, ...c });
  const isDefault = (Object.keys(DEFAULT_CONFIG) as (keyof SystemConfig)[]).every((k) => system[k] === DEFAULT_CONFIG[k]);
  return (
    <section className="view" id="v-settings">
      <article className="lesson">
        <h1>Innstillinger</h1>

        <h2>Motstandere</h2>
        <Toggle id="opt-opps" label="Motstanderne melder" desc="På: Øst og Vest åpner, melder inn og dobler etter samme system som deg. Av: de har svake kort og passer alltid, så du kan øve på systemet i ro. Gjelder fra neste hånd." checked={settings.opps} onChange={(v) => onSettings({ ...settings, opps: v })} />
        <p className="sublabel">Hvor godt de spiller kortene</p>
        <p className="why">Gjelder både når de spiller motspill og når de er spillefører. I spilleføringsoppgavene spiller motstanderne alltid perfekt.</p>
        <Choice name="motstandere" value={settings.defenders} options={DEFENDER_LEVELS} onChange={(v) => onSettings({ ...settings, defenders: v })} />

        <h2>Budsystem</h2>
        <p className="why">Standard er budsystemet fra Funbridge-innstillingene dine. Endringene gjelder både dine bud, robotenes bud og forklaringene.</p>
        <p className="sublabel">Åpning med 11 hp</p>
        <Choice name="aapning" value={system.minOpen} onChange={(v) => set({ minOpen: v })} options={[
          { id: '11', title: '11 hp med god fordeling', desc: 'Minst 14 poeng med lengdepoeng, eller regelen om 20 (standard).' },
          { id: '12', title: 'Minst 12 hp', desc: 'Åpne aldri med 11 hp.' },
        ]} />
        <Toggle id="cfg-multi" label="Multi 2♦" desc="På: 2♦ viser en svak hånd med 6 hjerter eller 6 spar. Av: 2♦ er en svak åpning med 6 ruter." checked={system.multi} onChange={(v) => set({ multi: v })} />
        <Toggle id="cfg-minor" label="Overføringer til minor etter 1NT" desc="På: 2♠ ber om 3♣ og 2NT ber om 3♦. Av: 2NT er invitt med 8–9 hp." checked={system.minorTransfers} onChange={(v) => set({ minorTransfers: v })} />
        <Toggle id="cfg-smolen" label="Smolen" desc="Etter 1NT – 2♣ – 2♦ viser hopp til 3♥/3♠ fire kort i fargen og fem i den andre majoren." checked={system.smolen} onChange={(v) => set({ smolen: v })} />
        <p className="sublabel">Svar på 2♣</p>
        <Choice name="tokloever" value={system.twoClubResponses} onChange={(v) => set({ twoClubResponses: v })} options={[
          { id: 'ess', title: 'Ess-svar', desc: 'Du svarer i fargen der du har ess, 2♦ uten ess (standard).' },
          { id: 'vent', title: '2♦ venter', desc: '2♦ venter; med 8+ hp og god femkortsfarge melder du den.' },
        ]} />
        <p className="sublabel">Blackwood</p>
        <Choice name="blackwood" value={system.blackwood} onChange={(v) => set({ blackwood: v })} options={[
          { id: '3041', title: '30/41', desc: '5♣ = 0 eller 3, 5♦ = 1 eller 4 (standard).' },
          { id: '1430', title: '14/30', desc: '5♣ = 1 eller 4, 5♦ = 0 eller 3.' },
        ]} />
        {!isDefault && <button className="btn ghost" style={{ marginTop: 10 }} onClick={() => onSystem({ ...DEFAULT_CONFIG })}>Tilbake til Funbridge-oppsettet</button>}

        <h2>Hjelp</h2>
        <Toggle id="opt-help" label="Forklaring og tilbakemelding underveis" desc="Forklaring før du melder, og tilbakemelding etter hvert bud." checked={settings.help} onChange={(v) => onSettings({ ...settings, help: v })} />
        <Toggle id="opt-hp" label="Vis hp for hånden min" checked={settings.showHp} onChange={(v) => onSettings({ ...settings, showHp: v })} />
        <Toggle id="opt-zoom" label="Forstørr fargen før jeg spiller et kort" desc="To trykk: først forstørres fargen, så velger du kortet." checked={settings.zoom} onChange={(v) => onSettings({ ...settings, zoom: v })} />
        <Toggle id="opt-instant" label="Si fra med en gang i spilleføringsoppgavene" desc="Av: du spiller oppgaven ferdig og får vite etterpå hvor det gikk galt." checked={settings.puzzleInstant} onChange={(v) => onSettings({ ...settings, puzzleInstant: v })} />

        <h2>Statistikk</h2>
        <p className="why">Bare første forsøk på en hånd teller. Bud du melder på nytt med de samme kortene, teller ikke.</p>
        {reset === 'done' ? (
          <p>Statistikken for bud og utspill er nullstilt.</p>
        ) : reset === 'ask' ? (
          <div className="acts">
            <button className="btn" style={{ background: 'var(--bad)' }} onClick={() => { onResetStats(); setReset('done'); }}>Ja, start på nytt</button>
            <button className="btn ghost" onClick={() => setReset(null)}>Avbryt</button>
          </div>
        ) : (
          <button className="btn ghost" onClick={() => setReset('ask')}>Nullstill statistikken for bud og utspill</button>
        )}
      </article>
    </section>
  );
}
