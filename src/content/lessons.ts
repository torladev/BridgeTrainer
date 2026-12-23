// Korte leksjoner. Budene følger systemet fra Funbridge-innstillingene (docs/BUDSYSTEM.md).
import type { ThemeId } from '../bidding/practice';

export type Block =
  | { p: string }
  | { h: string }
  | { hand: string; caption: string } // spar.hjerter.ruter.kløver med norske valører
  | { tip: string };

export interface Lesson {
  id: string;
  title: string;
  summary: string;
  blocks: Block[];
  /** Øvelse leksjonen peker til. Mangler den, finnes det ingen øvelse ennå. */
  practice?: { label: string; target: ThemeId | 'puzzles' | 'leads' };
}

export const LESSONS: Lesson[] = [
  {
    id: 'aapning',
    title: 'Poengtelling og åpningsbud',
    summary: 'Tell honnørpoeng, og velg riktig åpning.',
    practice: { label: 'Øv på åpningsbud', target: 'aapning' },
    blocks: [
      { p: 'Honnørpoeng (hp): ess = 4, konge = 3, dame = 2, knekt = 1. Det er 40 hp i kortstokken, så en gjennomsnittshånd har 10.' },
      { p: 'I tillegg kan du telle lengdepoeng: ett poeng for hvert kort over fire i en farge. En sekskortsfarge gir to lengdepoeng.' },
      { h: 'Når åpner du?' },
      { p: 'I ditt system åpner du med 12 hp eller mer. Med 11 hp åpner du når du har en god fordeling: minst 14 poeng med lengdepoeng, eller etter regelen om 20 (hp + antall kort i de to lengste fargene er minst 20).' },
      { h: 'Hvilken farge?' },
      { p: 'Med fem eller flere kort i hjerter eller spar åpner du i den fargen (5-korts major). Uten det åpner du i lengste minor: 1♦ lover minst fire ruter. 1♣ har vanligvis minst tre kløver, men kan ha bare to i ett tilfelle: 4-4 i major med 3♦ og 2♣.' },
      { hand: 'E K 8 5 3.K 4.D 7 2.Kn 6 3', caption: '13 hp og fem spar: åpne 1♠.' },
      { hand: 'E 8 5.K D 4 3.Kn 7 2.E 6 3', caption: '14 hp, ingen femkortsfarge, 3-3 i minor: åpne 1♣.' },
      { h: 'Balanserte hender' },
      { p: 'Med 15–17 hp og balansert hånd (4-3-3-3, 4-4-3-2 eller 5-3-3-2) åpner du 1NT. Med 20–21 åpner du 2NT. Med 22–23 eller en sterk hånd med god lang farge (18–23) åpner du 2♣.' },
      { hand: 'K D 5.E Kn 4.K 7 6 3.E 6 2', caption: '17 hp og balansert: åpne 1NT.' },
      { h: 'Svake åpninger' },
      { p: 'Med 5–10 hp og seks gode kort i hjerter eller spar åpner du 2♥ eller 2♠. Er fargen svakere, bruker du Multi 2♦. Med sju kort og 2–8 hp kan du sperre på 3-trinnet.' },
      { tip: 'Tell alltid poengene før du ser på fargene. Poengene bestemmer om du skal åpne – fargene bestemmer hva du åpner med.' },
    ],
  },
  {
    id: 'svar',
    title: 'Svar på åpning i farge',
    summary: 'Hold budgivningen i gang og vis tilpass.',
    practice: { label: 'Øv på svar', target: 'svar-farge' },
    blocks: [
      { p: 'Når makker åpner på 1-trinnet, svarer du med 6 hp eller mer. Med 0–5 hp passer du.' },
      { h: 'Over minoråpning (1♣/1♦)' },
      { p: 'Vis en firekortsfarge i hjerter eller spar først. Med fire kort i begge melder du 1♥. Uten firekorts major og balansert hånd melder du 1NT (6–10), 2NT (11–12) eller 3NT (13–15).' },
      { hand: 'E D 8 5.K Kn 4.7 6.D 10 9 3', caption: 'Makker åpner 1♦. 12 hp og fire spar: meld 1♠.' },
      { h: 'Over majoråpning (1♥/1♠)' },
      { p: 'Støtte er viktigst. Med minst tre kort i makkers farge og 6–10 hp høyner du til 2. Med fire kort og 11–12 hp inviterer du med 3. Med fem kort og svak hånd sperrer du med 4.' },
      { p: 'Uten tilpass: 1NT viser 6–10 hp og er ikke krav. 2NT viser 11 hp, og 3NT viser 12–15 hp. En ny farge på 2-trinnet viser 10+ hp og er krav én runde, men ikke utgangskrav i ditt system.' },
      { hand: 'E 8 5.K Kn 4 3.D 6.D 10 9 3', caption: 'Makker åpner 1♥. 12 hp og fire hjerter: meld 3♥ (invitt).' },
      { tip: 'Tenk «vis tilpass tidlig». Når dere har funnet en farge med minst åtte kort til sammen, er resten bare å finne riktig høyde.' },
    ],
  },
  {
    id: 'grand',
    title: '1NT: Stayman og overføringer',
    summary: 'Finn majortilpass etter makkers 1NT.',
    practice: { label: 'Øv på svar på 1NT', target: 'svar-1nt' },
    blocks: [
      { p: 'Makker har 15–17 hp og balansert hånd. Med 0–7 hp og ingen lang farge passer du. Med 10–15 uten firekorts major melder du 3NT.' },
      { h: 'Stayman (2♣)' },
      { p: 'Med 8+ hp og en firekortsfarge i hjerter eller spar spør du med 2♣. Makker svarer 2♥ eller 2♠ med fire kort, ellers 2♦.' },
      { hand: 'E D 8 5.K 4 2.7 6 2.10 9 3', caption: '9 hp og fire spar: meld 2♣ (Stayman).' },
      { h: 'Overføringer (2♦ og 2♥)' },
      { p: 'Med fem eller flere hjerter melder du 2♦, og makker melder 2♥. Med fem spar melder du 2♥, og makker melder 2♠. Da blir den sterke hånden spillefører. Overføring kan brukes med alt fra 0 hp.' },
      { hand: '8 5.D 10 9 4 3.7 6 2.10 9 3', caption: '2 hp og fem hjerter: meld 2♦, og pass på 2♥.' },
      { h: 'Smolen' },
      { p: 'Med 5-4 i major og utgangsstyrke spør du først med Stayman. Svarer makker 2♦, hopper du til 3 i firekortsfargen din. Da viser du fem kort i den andre majoren, og makker kan velge.' },
      { tip: 'I ditt system kan du også overføre til minor: 2♠ til kløver og 2NT til ruter, med minst seks kort og svak hånd.' },
    ],
  },
  {
    id: 'innmelding',
    title: 'Når motstanderne melder',
    summary: 'Innmelding, opplysningsdobling og negativ dobling.',
    practice: { label: 'Øv på innmeldinger', target: 'innmelding' },
    blocks: [
      { p: 'Ofte åpner motstanderen før deg. Da har du tre vanlige valg: melde inn en farge, doble, eller passe. Å passe er helt greit – du trenger ikke melde bare fordi du har poeng.' },
      { h: 'Innmelding i farge' },
      { p: 'Med minst fem kort i en god farge og 8–17 hp melder du fargen på 1-trinnet. På 2-trinnet trenger du mer: 11–17 hp og en god farge.' },
      { hand: 'K D Kn 8 5.E 4.7 6 2.D 9 3', caption: 'Øst åpner 1♦. 12 hp og fem gode spar: meld 1♠.' },
      { h: 'Opplysningsdobling' },
      { p: 'Dobling av en åpning på lavt trinn er ikke straff. Den sier: «Jeg har 12+ hp, er kort i fargen deres og kan støtte de andre fargene. Meld din beste farge.»' },
      { hand: 'K D 8 5.E Kn 9 4.6.K 10 7 3', caption: 'Øst åpner 1♦. 13 hp, kort i ruter og fire kort i resten: dobl.' },
      { h: 'Når makker dobler' },
      { p: 'Da må du melde, selv med 0 hp – ellers spiller motstanderne doblet. Med 0–8 hp melder du billigst mulig, med 9–11 hopper du, og med 12+ går du til utgang når du har en major.' },
      { h: 'Negativ dobling' },
      { p: 'Makker åpner, og motstanderen melder inn. Dobler du nå, viser du poeng og de fargene ingen har meldt – særlig fire kort i en umeldt major.' },
      { hand: '8 5.K D 7 4.K 6 3.Kn 9 5 2', caption: 'Makker åpner 1♦, Øst melder 1♠. 9 hp og fire hjerter: dobl (negativ).' },
      { tip: 'Motstandernes bud gir deg også informasjon. Kongen din er mer verdt når den som har meldt fargen, sitter foran deg, enn når de sitter bak.' },
    ],
  },
  {
    id: 'plan',
    title: 'Legg en plan før første kort',
    summary: 'Tell vinnere og tapere, og finn de manglende stikkene.',
    practice: { label: 'Prøv spilleføringsoppgaver', target: 'puzzles' },
    blocks: [
      { p: 'Når blindemann legges ned, skal du ikke spille fort. Tell først hvor mange stikk du har, og hvor de manglende skal komme fra.' },
      { h: 'I grand: tell vinnere' },
      { p: 'Tell stikk du kan ta uten å gi fra deg ledelsen: ess, konger med ess, og så videre. Mangler du stikk, må du godspille en farge (gjerne den lengste), ta en maske, eller begge deler.' },
      { h: 'I trumf: tell tapere' },
      { p: 'Tell tapere i hånden med flest trumf. Tapere kan fjernes ved å trumfe dem på blindemann (den korte trumfhånden), eller ved å kaste dem på vinnere i en annen farge.' },
      { h: 'Rekkefølgen er viktig' },
      { p: 'Trekk trumf tidlig så motspillet ikke trumfer vinnerne dine – men ikke før du har trumfet de taperne du trenger å trumfe på blindemann. Og kast tapere før du gir motspillet ledelsen.' },
      { tip: 'Spør deg selv: Hva kan gå galt? Hvis motspillet kommer inn, hvilke stikk kan de ta? Spill slik at det ikke skjer.' },
    ],
  },
  {
    id: 'teknikk',
    title: 'Maske, godspilling og innkomster',
    summary: 'Teknikker som gir de ekstra stikkene.',
    practice: { label: 'Prøv spilleføringsoppgaver', target: 'puzzles' },
    blocks: [
      { h: 'Maske' },
      { p: 'Med E D hos blindemann spiller du lavt fra hånden mot E D. Sitter kongen hos motspilleren som spiller før blindemann, vinner damen. Spiller du esset først, eller damen fra blindemann, vinner kongen.' },
      { h: 'Godspilling' },
      { p: 'En lang farge gir stikk når motspillerne har gått tom. Du må ofte gi bort et stikk eller to først. Sørg for at du har en innkomst til fargen etterpå.' },
      { h: 'Høyt kort fra den korte hånden' },
      { p: 'Med K 2 på hånden og E D Kn 4 3 hos blindemann spiller du kongen først. Ellers blokkerer kongen fargen, og blindemanns kort blir stående.' },
      { h: 'Holde tilbake' },
      { p: 'I grand kan du la motspillerne vinne de første stikkene i fargen de spiller ut, før du tar esset. Da har den andre motspilleren ingen kort igjen i fargen når han kommer inn.' },
      { tip: 'Innkomster er som broer mellom hendene. Ikke brenn dem for tidlig.' },
    ],
  },
  {
    id: 'utspill',
    title: 'Utspill',
    summary: 'Velg første kort mot grand og mot trumf.',
    practice: { label: 'Øv på utspill', target: 'leads' },
    blocks: [
      { h: 'Mot grand' },
      { p: 'Spill ut din lengste farge, så den kan godspilles. Med en sekvens (E K D, K D Kn, D Kn 10) spiller du ut det øverste kortet. Ellers spiller du ut fjerde høyeste.' },
      { hand: 'K D Kn 5 3.8 4.7 6 2.Kn 9 3', caption: 'Mot 3NT: spill ut ♠K (topp av sekvens).' },
      { hand: 'K 9 7 5 3.8 4.D 6 2.Kn 9 3', caption: 'Mot 3NT: spill ut ♠5 (fjerde høyeste).' },
      { h: 'Mot trumf' },
      { p: 'Gode utspill: E fra E K, topp av sekvens, en singelton (så du kan trumfe senere), eller høyeste fra en dobbelton. Unngå å spille ut fra en farge med esset uten kongen – du kan miste esset.' },
      { hand: '8 5 3.E K 4.Kn 10 9 2.9 6 3', caption: 'Mot 4♠: spill ut ♥E.' },
      { tip: 'Lytt til budene. Har motstanderne vist en farge, er det ofte lurt å spille en annen. Har makker meldt, spiller du ut i makkers farge.' },
    ],
  },
  {
    id: 'motspill',
    title: 'Slik beiter dere kontrakten',
    summary: 'Tell stikk, og følg fire enkle regler.',
    practice: { label: 'Øv på motspill', target: 'motspill' },
    blocks: [
      { p: 'Omtrent annenhver hånd er det motstanderne som spiller kontrakten. Da er jobben å ta nok stikk til at den går bet. Du ser bare dine egne kort og blindemann – resten må du tenke deg til.' },
      { h: 'Hvor mange stikk trenger dere?' },
      { p: 'Mot 3NT trenger dere 5 stikk, mot 4♥ eller 4♠ trenger dere 4, og mot 5♣ eller 5♦ trenger dere 3. Tenk på det før du spiller: Hvor kan de stikkene komme fra?' },
      { h: 'Fire regler som ofte hjelper' },
      { p: 'Annenhånd lavt: Når spillefører spiller lavt, og du er neste, legger du som regel lavt. Da må spillefører gjette.' },
      { p: 'Tredjehånd høyt: Når makker spiller ut et lavt kort, og blindemann legger lavt, spiller du høyt for å vinne stikket eller tvinge ut et høyt kort. Har du to like gode, for eksempel K og D, legger du den laveste.' },
      { p: 'Dekk en honnør med en honnør: Spiller blindemann damen, og du har kongen, legger du ofte kongen. Da kan makkers knekt eller tier bli god.' },
      { p: 'Returner makkers farge: Når du kommer inn, er makkers farge et godt valg hvis du ikke ser noe klart bedre.' },
      { h: 'Bruk budrunden' },
      { p: 'Har spillefører åpnet 1NT, har spillefører 15–17 hp. Ser du 10 hp hos blindemann og har 8 selv, har makker bare 5–7. Under spillet finner du dette under «Bud og stikk».' },
      { tip: 'Tell poeng: 40 minus dine, blindemanns og det spillefører har vist. Resten har makker.' },
    ],
  },
  {
    id: 'markeringer',
    title: 'Markeringer i forsvar',
    summary: 'Hva det betyr om du legger det minste eller nest minste kortet.',
    practice: { label: 'Øv på motspill', target: 'motspill' },
    blocks: [
      { p: 'Når du er motspiller, kan kortene du legger, fortelle makker noe. Det kalles markeringer. Appen bruker standard markeringer, som i Norge ofte kalles «norsk fordeling».' },
      { h: 'Fordelingsmarkering' },
      { p: 'Når spillefører spiller en farge, viser du hvor mange kort du har i den:' },
      { p: 'Høyt, så lavt (nest minste, deretter minste) viser et partall: 2, 4 eller 6 kort. Med ♠9 6 4 2 legger du først ♠4 og så ♠2. Med to kort, for eksempel ♠8 3, legger du ♠8 først.' },
      { p: 'Lavt, så høyt (minste, deretter nest minste) viser et oddetall: 3 eller 5 kort. Med ♠9 6 2 legger du ♠2 først.' },
      { tip: 'Hvorfor? Makker kan telle: 13 kort minus blindemanns, sine egne og dine – resten har spillefører. Da vet makker for eksempel når esset skal tas: akkurat når spillefører er tom, så blindemanns lange farge ikke kan nås.' },
      { h: 'Oppmuntring' },
      { p: 'Når makker spiller ut en farge og du ikke skal vinne stikket, forteller du om du vil ha fargen fortsatt: høyt kort betyr «fortsett», lavt kort betyr «bytt farge».' },
      { p: 'Makker spiller ut ♥E. Med ♥K 8 3 legger du ♥8 – du vil gjerne at makker fortsetter, så kongen din blir god. Med ♥9 6 2 legger du ♥2.' },
      { h: 'Hvilken markering gjelder?' },
      { p: 'En enkel huskeregel: Spiller makker fargen, markerer du oppmuntring. Spiller spillefører fargen, markerer du fordeling. Bruk bare kort som ikke koster stikk – kast aldri et kort du trenger.' },
      { h: 'Andre avtaler' },
      { p: 'Noen spiller lavinter (det omvendte): lavt kort er oppmuntrende, og lavt så høyt viser partall. Andre bruker Lavinthal når de kaster: kastet viser hvilken annen farge de vil ha. Avtal med makker hva dere bruker – i Funbridge står det under innstillingene for markeringer.' },
      { tip: 'I øvelsen «Motspill» markerer makker for deg, og makker leser også kortene dine. Et lavt kort kan få makker til å bytte farge, så tenk deg om før du legger det minste. I gjennomgangen ser du om markeringene stemte med hånden din.' },
    ],
  },
];
