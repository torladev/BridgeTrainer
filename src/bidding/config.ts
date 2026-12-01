// Valg i budsystemet. Standard er oppsettet fra Funbridge-innstillingene (docs/BUDSYSTEM.md).

export interface SystemConfig {
  /** '11': 11 hp med god fordeling (14 poeng eller regelen om 20). '12': minst 12 hp. */
  minOpen: '11' | '12';
  /** Multi 2♦ (svak 2 i en major). Av: 2♦ er svak 2 i ruter. */
  multi: boolean;
  /** Overføringer til minor etter 1NT (2♠ → kløver, 2NT → ruter). Av: 2NT er invitt. */
  minorTransfers: boolean;
  /** Smolen etter 1NT – 2♣ – 2♦ med 5-4 i major og utgangsstyrke. */
  smolen: boolean;
  /** Svar på 2♣: 'ess' = ess-svar, 'vent' = 2♦ venter, naturlige svar med god farge. */
  twoClubResponses: 'ess' | 'vent';
  /** Blackwood-svar: '3041' = 5♣ 0/3, 5♦ 1/4. '1430' = 5♣ 1/4, 5♦ 0/3. */
  blackwood: '3041' | '1430';
}

export const DEFAULT_CONFIG: SystemConfig = {
  minOpen: '11',
  multi: true,
  minorTransfers: true,
  smolen: true,
  twoClubResponses: 'ess',
  blackwood: '3041',
};

/** Gjeldende valg. Endres bare via setConfig, så forklaringer regnes ut på nytt. */
export const cfg: SystemConfig = { ...DEFAULT_CONFIG };
let version = 0;
export const configVersion = () => version;

export function setConfig(c: Partial<SystemConfig>) {
  Object.assign(cfg, c);
  version++;
}
