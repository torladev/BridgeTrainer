// Spilleføringsoppgaver. Du er Syd og spiller både din hånd og blindemann (Nord).
// Hver oppgave er sjekket med DDS: kontrakten står med riktig spilleføring mot perfekt motspill,
// og den vanlige feilen gjør at den kan beites (se puzzles.test.ts).
import type { Card, Seat, Strain } from '../engine/cards';

export interface Puzzle {
  id: string;
  title: string;
  technique: string;
  /** Hendene i PBN-format fra Nord. */
  deal: string;
  contract: string; // f.eks. '4S'
  declarer: Seat;
  lead: Card; // Vests utspill
  /** Nøytral oppgavetekst som ikke røper løsningen. Tittel og teknikk vises først etterpå. */
  intro: string;
  hint: string;
  solution: string;
  /** Kort Nord/Syd spiller i den vanlige feilen (fra og med første kort etter utspillet). Brukes i testen. */
  trap: string[];
}

export const PUZZLES: Puzzle[] = [
  {
    id: 'trumf-pa-blindemann',
    title: 'Trumf taperen på blindemann',
    technique: 'Trumfe tapere',
    deal: 'N:T76.52.K854.A765 432.9876.76.T982 AKQJ5.A43.A32.43 98.KQJT.QJT9.KQJ',
    contract: '4S',
    declarer: 'S',
    lead: { suit: 'C', rank: 13 },
    intro: 'Du spiller 4♠. Vest spiller ut ♣K. Tell taperne dine og legg en plan før du spiller fra blindemann.',
    hint: 'Du har to hjertertapere. Blindemann har bare to hjerter – og tre trumf. Hva skjer med trumfene på blindemann hvis du trekker trumf med en gang?',
    solution:
      'Du har fire tapere: to i hjerter, én i kløver og én i ruter. Løsningen er å trumfe den tredje hjerteren på blindemann. ' +
      'Ta ♣E, spill ♥E og en hjerter til. Når du er inne igjen, trumfer du den siste hjerteren hos Nord. ' +
      'Trekker du trumf først, bruker du opp blindemanns tre trumf, og da er det ingen igjen til å trumfe med.',
    trap: ['CA', 'C3', 'S6', 'SA', 'SK', 'S7', 'SQ', 'ST'],
  },
  {
    id: 'maske',
    title: 'Ta masken riktig vei',
    technique: 'Maske',
    deal: 'N:AQ4.652.543.A652 T963.874.9876.87 752.AK3.AKQ2.K43 KJ8.QJT9.JT.QJT9',
    contract: '3N',
    declarer: 'S',
    lead: { suit: 'H', rank: 12 },
    intro: 'Du spiller 3NT. Vest spiller ut ♥D. Tell stikkene dine og legg en plan før du spiller fra blindemann.',
    hint: 'Blindemann har ♠E D. Hvis ♠K sitter hos Vest, kan du vinne med damen – men bare hvis du spiller mot E D fra din egen hånd.',
    solution:
      'Du har 8 sikre stikk: ♠E, to i hjerter, tre i ruter og to i kløver. Det niende stikket kommer fra en maske i spar. ' +
      'Spill en liten spar fra hånden din mot blindemann. Når Vest legger lavt, legger du ♠D. Fordi Vest har kongen, vinner damen. ' +
      'Spiller du ♠E først eller legger damen fra blindemann, får du aldri to sparstikk.',
    trap: ['H2', 'HA', 'S2', 'SA', 'SQ', 'S5'],
  },
  {
    id: 'innkomst',
    title: 'Spar innkomsten til fargen din',
    technique: 'Godspille en farge',
    deal: 'N:732.A52.54.KQJT9 T94.876.J987.652 AK5.K43.AK632.43 QJ86.QJT9.QT.A87',
    contract: '3N',
    declarer: 'S',
    lead: { suit: 'H', rank: 12 },
    intro: 'Du spiller 3NT. Vest spiller ut ♥D. Tell stikkene dine og legg en plan før du spiller fra blindemann.',
    hint: 'Motspillet kan holde tilbake ♣E til du er tom for kløver. Hvordan kommer du da over til blindemann for å ta de gode kløverne?',
    solution:
      'Du trenger kløverstikkene, og må derfor drive ut ♣E. Motspillet holder tilbake esset til du ikke har flere kløver. ' +
      'Da trenger du en innkomst til blindemann: ♥E. Vinn derfor utspillet med ♥K på hånden, og spar ♥E. ' +
      'Spill kløver til esset er ute, og kom deg over til blindemann med ♥E for å ta resten av kløverne.',
    trap: ['HA', 'H3'],
  },
  {
    id: 'hold-tilbake',
    title: 'Hold tilbake esset',
    technique: 'Holde tilbake',
    deal: 'N:54.QJ65.K876.KQ4 87.8732.A54.8765 A32.AK4.QJT9.A32 KQJT96.T9.32.JT9',
    contract: '3N',
    declarer: 'S',
    lead: { suit: 'S', rank: 13 },
    intro: 'Du spiller 3NT. Vest spiller ut ♠K. Tell stikkene dine og legg en plan før du spiller fra blindemann.',
    hint: 'Hvis Øst kommer inn med ♦E og har en spar igjen å spille tilbake, tar Vest alle sparene sine. Kan du sørge for at Øst er tom for spar?',
    solution:
      'Du må gi bort ett stikk til ♦E. Ser du på sparene: Vest har en lang farge og ingen innkomst ved siden av. ' +
      'La ♠K og ♠D gå, og ta først ♠E i tredje runde. Da har Øst ingen spar igjen. ' +
      'Når Øst kommer inn med ♦E, kan han ikke nå Vests spar, og du tar resten.',
    trap: ['S4', 'SA'],
  },
  {
    id: 'kast-taper',
    title: 'Kast taperne før du trekker trumf',
    technique: 'Kaste tapere',
    deal: 'N:K54.765.AKQ3.765 876.32.T765.JT98 A32.KQJT98.4.432 QJT9.A4.J982.AKQ',
    contract: '4H',
    declarer: 'S',
    lead: { suit: 'S', rank: 12 },
    intro: 'Du spiller 4♥. Vest spiller ut ♠D. Tell taperne dine og legg en plan før du spiller fra blindemann.',
    hint: 'Blindemann har ♦E K D, og du har bare én ruter. Hva kan du gjøre med de to siste ruterne før du slipper motspillet inn?',
    solution:
      'Du har fem tapere: ♥E, tre i kløver og én i spar. Men blindemann har tre rutervinnere, og du har bare én ruter. ' +
      'Vinn utspillet med ♠K hos blindemann, ta ♦E, ♦K og ♦D, og kast to av kløverne dine (eller en kløver og en spar). ' +
      'Først da trekker du trumf. Spiller du trumf først, tar Vest ♥E og tre kløverstikk, og kontrakten går bet.',
    trap: ['SK', 'S2', 'H5', 'HK'],
  },
  {
    id: 'blokkering',
    title: 'Høyt kort fra den korte hånden først',
    technique: 'Unngå blokkering',
    deal: 'N:642.532.AQJ43.65 875.987.765.T987 AK3.A64.K2.AJ432 QJT9.KQJT.T98.KQ',
    contract: '3N',
    declarer: 'S',
    lead: { suit: 'H', rank: 13 },
    intro: 'Du spiller 3NT. Vest spiller ut ♥K. Tell stikkene dine og legg en plan før du spiller fra blindemann.',
    hint: 'Blindemann har ingen innkomster utenom ruter. Hvis ♦K står igjen på hånden din etter to runder, blir ruterne hos Nord sittende fast.',
    solution:
      'Med to kort i ruter på din hånd og fem hos blindemann må du spille det høye kortet fra den korte hånden først. ' +
      'Ta ♥E, spill ♦K, og så ♦2 til blindemanns E D Kn. Da løper resten av ruterne. ' +
      'Spiller du ♦2 til esset først, vinner ♦K neste runde, og blindemanns ruter blir stående uten innkomst.',
    trap: ['H2', 'HA', 'D2', 'DA', 'DQ', 'DK'],
  },
];

export const puzzleTrump = (p: Puzzle) => p.contract[1] as Strain;
