# BridgeTrainer – plan

En øvingsapp for bridge der du byr og spiller alene mot roboter. Du ser hva hvert bud
betyr før du sender det, og etter hvert spill får du en gjennomgang av budgivningen og
spilleføringen.

**Målgruppe:** deg selv – nybegynner som har sett på gode spillere og spiller av og til
på Funbridge.
**Språk:** norsk.
**Enheter:** mobil først, men skal fungere godt på PC.

---

## 1. Artefakt eller GitHub-repository?

**Anbefaling: GitHub-repository (dette repoet), publisert gratis med GitHub Pages som en
installerbar web-app (PWA).**

| | Artefakt | GitHub-repo + GitHub Pages |
|---|---|---|
| Størrelse | Én side, best til små ting | Ubegrenset, mange filer og moduler |
| Double dummy-løser (WebAssembly) | Tungvint | Enkelt |
| Installere på mobil som app | Nei | Ja (PWA, «Legg til på startskjerm») |
| Virker uten nett | Nei | Ja |
| Lagre fremgang over tid | Begrenset | Ja (lagres på enheten) |
| Tester av budmotoren | Nei | Ja – viktig for at fasiten skal være riktig |
| Kostnad | Gratis | Gratis |

En artefakt kan likevel være nyttig som en **rask, klikkbar designskisse** før vi bygger
det ordentlig.

---

## 2. Budsystem

Du spurte om jeg kan lese skjermen din når du åpner Funbridge. Det kan jeg ikke fra denne
skyøkten, og Funbridge kjører nok på telefonen din uansett. Det enkleste er at du
**tar et skjermbilde av budsysteminnstillingen i Funbridge og sender det her i chatten**,
eller skriver navnet på systemet.

Imens bygger vi på et **5-korts major-grunnlag** (1NT = 15–17, sterk 2♣, Stayman og
overføringer). Det er felles for Norsk Standard, SAYC og fransk standard, og ligger nær
det Funbridge-robotene byr. Budsystemet legges i egne datafiler, så det er lett å bytte
eller justere når vi vet nøyaktig hva du bruker.

---

## 3. Innhold (moduler)

### 3.1 Budøvelser
- Du får en hånd (med poengtelling som kan slås av og på) og byr med en robotmakker.
- **Budboksen:** når du trykker på et bud, løftes det ut som et budkort, og det dukker opp
  et panel med *hva budet betyr* (f.eks. «1♥: 12–21 hp, minst 5 hjerter»). Du må trykke
  **Meld 1♥** for å sende. Du kan angre og prøve et annet bud fritt før du sender.
- Robotenes bud kan også trykkes på for å se hva de betyr.
- **Gjennomgang etterpå:** hvert av budene dine vises med grønn/gul/rød markering:
  «Du meldte 2♥. Systemet anbefaler 3♥ fordi du har 4-korts støtte og 11 hp (invitt).»
  Pluss: beste kontrakt for paret ut fra double dummy-tabellen.
- Temaøvelser: «Åpningsbud», «Svar på 1NT», «Stayman», «Overføringer», «Gjenmelding»
  osv. Kortene deles slik at temaet faktisk oppstår.

### 3.2 Spill hele spill
- Bud og spill hele spillet mot tre roboter (du er alltid Syd, eller spillefører hvis
  makker blir blindemann – du styrer begge hender).
- **Analyse etterpå**, kort for kort: «Dette kortet kostet ett stikk – ♠K var bedre.»
  Stikk-for-stikk-tidslinje der du kan spole frem og tilbake.
- Resultat sammenlignet med «par» (beste mulige resultat for begge parter).

### 3.3 Spilleføringsoppgaver
- Kuraterte oppgaver: «Du spiller 4♠. Vest spiller ut ♥K. Legg en plan.»
- Hver oppgave er knyttet til en teknikk: telle tapere/vinnere, maske, trumfe tapere
  på blindemann, etablere en farge, kommunikasjon (innkommer), holde tilbake (duck).
- Hint-knapp, så fasit med forklaring.

### 3.4 Utspill og teori
- Utspillsøvelser: «Hva spiller du ut mot 3NT?» med forklaring.
- Korte leksjoner (2–3 min) med interaktive eksempler: poengtelling, åpningsbud,
  svar, konvensjoner, spilleteknikker. Leksjonene peker videre til relevante øvelser.

### 3.5 Fremgang
- Enkel statistikk lagret på enheten: hvor ofte budet ditt stemte med systemet per tema,
  hvilke teknikker du har løst, «øv mer på dette».

---

## 4. Hvordan forklaringer og analyse lages (gratis og innebygd)

```
          ┌──────────────────────┐
          │  Budsystem (data)    │  regler: hp-intervall, fargelengder,
          │  regler + tekster    │  fordeling, sekvens → bud + forklaring
          └─────────┬────────────┘
                    │
     ┌──────────────┼───────────────────┐
     ▼              ▼                   ▼
 Robotbud     «Hva betyr budet?»    Fasit i gjennomgang
 (velger      (beskriver budet i    (sammenligner ditt bud
  regel)       denne sekvensen)      med anbefalt regel)

          ┌──────────────────────┐
          │ Double dummy-løser   │  DDS (Bo Haglund, åpen kildekode)
          │ (WebAssembly, egen   │  kompilert til WebAssembly, kjører i
          │  tråd / Web Worker)  │  bakgrunnen uten å fryse appen
          └─────────┬────────────┘
     ┌──────────────┼────────────────────┐
     ▼              ▼                    ▼
 Beste kontrakt   Kort-for-kort-       Robotenes spill
 / par            analyse (tapte       (simulerer mulige
                  stikk per kort)      fordelinger og velger
                                       kortet som er best i snitt)
```

**Viktig prinsipp:** robotene byr med de *samme reglene* som forklarer budene. Da stemmer
forklaringen alltid med det roboten faktisk mener.

**Ærlig forbehold:** double dummy-analyse vet hvor alle kortene sitter. Noen ganger er
«det beste kortet» bare best fordi løseren kan se alt. Analysen skal derfor skille mellom
«tapte stikk uansett fordeling» (klar feil) og «tapte stikk med denne fordelingen»
(kanskje uflaks), og spilleføringsoppgavene får håndskrevne forklaringer.

---

## 5. Teknologi

| Del | Valg | Hvorfor |
|---|---|---|
| Rammeverk | Vite + React + TypeScript | Raskt, utbredt og typesikkert (viktig for bridgelogikk) |
| Stil | CSS med design-tokens (CSS-variabler) | Full kontroll over filtbord-designet |
| Double dummy | DDS → WebAssembly i Web Worker | Rask og presis analyse, gratis |
| Lagring | IndexedDB / localStorage | Fremgang lagres lokalt, ingen konto |
| App | PWA (manifest + service worker) | Installerbar på mobil, virker offline |
| Tester | Vitest | Hver budregel testes mot eksempler |
| Publisering | GitHub Pages via GitHub Actions | Gratis, automatisk ved hver endring |

Mappestruktur (forslag):

```
src/
  engine/        kortstokk, utdeling, regler for spill, stikk, poengberegning
  bidding/       budsystem-regler, robotbud, forklaringer, fasit
  dds/           WebAssembly-løser + worker
  play/          robotspill, kort-for-kort-analyse
  content/       spilleføringsoppgaver, utspillsoppgaver, leksjoner (JSON/Markdown)
  ui/            komponenter: Kort, Hånd, Bord, Budboks, Budkort, Gjennomgang
  screens/       Hjem, Budøvelse, Spill, Oppgaver, Leksjoner, Fremgang
docs/PLAN.md
```

---

## 6. Design – «Klubbrommet»

Ideen: appen skal føles som et bord i en norsk bridgeklubb – grønn filt, ekte budbokser
og kort – men lest gjennom en ryddig, moderne mobilapp. Klubb-preget sitter i bordet og
budboksen. Alt rundt (menyer, forklaringer, analyse) holdes stille og lettlest.

### Farger

| Navn | Hex | Bruk |
|---|---|---|
| Filt | `#1E4A38` | Bordflaten (med svak filtstruktur) |
| Dyp filt | `#12321F` | Kanter, bunnmeny, skygger på bordet |
| Kortflate | `#FAF7F0` | Kort, budkort, forklaringspanel |
| Fargerød | `#C21F32` | ♥ og ♦ |
| Fargesvart | `#1C1F1D` | ♠ og ♣, brødtekst |
| Messing | `#C9A24A` | Valgt bud, aktiv spiller, «din tur» |

Vurderingsfarger i gjennomgangen: grønn `#3E8E5A` (riktig), oker `#D49A2A` (akseptabelt),
rød `#B8452F` (feil) – alltid sammen med ikon og tekst, aldri bare farge.
Mørk modus: bordet er allerede mørkt; panelene får mørk filtgrå i stedet for kortflate.

### Typografi
- **Overskrifter:** *Young Serif* – en varm, litt gammeldags serif som passer klubbpreget,
  brukt sparsomt (skjermtitler, oppgavetitler).
- **Alt annet:** *Atkinson Hyperlegible* – laget for maksimal lesbarhet, perfekt for
  hp-tall, budforklaringer og små skjermer.
- Fargesymbolene ♠♥♦♣ får egen, litt større tegning så de er tydelige på mobil.

### Det ene minneverdige elementet: budboksen
Budene er tegnet som de fysiske budkortene fra en ekte budboks i viftform. Når du trykker
på et bud, glir kortet opp av boksen, og forklaringen vises som et kortflate-panel under:

```
┌───────────────────────────────┐
│  N  ♠ K 7 3                   │   ← makker (skjult under budgivning)
│                               │
│ V                       Ø     │
│        Budgivning             │
│   V    N    Ø    S            │
│   –   1♦   pass  ?            │
│                               │
│  S  ♠ A Q 8 5  ♥ K J 4        │   ← din hånd, 12 hp
│     ♦ 7 6  ♣ Q 10 9 3         │
├───────────────────────────────┤
│  ┌─────────────────────────┐  │
│  │ 1♠                      │  │   ← budkortet du løftet
│  │ 6+ hp, minst 4 spar.    │  │
│  │ Krav én runde.          │  │
│  │ [ Meld 1♠ ]   [ Angre ] │  │
│  └─────────────────────────┘  │
│  1  2  3  4  5  6  7          │   ← trinn
│  ♣  ♦  ♥  ♠  NT               │   ← farge
│  [Pass]   [Dobl]   [Redobl]   │
└───────────────────────────────┘
```

Budboksen er delt i to trykk (trinn → farge) så knappene blir store nok for tommelen.

### Gjennomgang etter spill (mobil)

```
┌───────────────────────────────┐
│ Gjennomgang          4♠ S  +1 │
├───────────────────────────────┤
│ Budgivning                    │
│  ✓ 1♠   Riktig                │
│  ! 2♠   Akseptabelt – 3♠ var  │
│         bedre med 4-korts     │
│         støtte og 11 hp.      │
├───────────────────────────────┤
│ Spilleføring    10 av 11 mulige│
│  Stikk 3: ♦K kostet et stikk. │
│  Bedre: trumf ruter-taperen   │
│  på blindemann først.         │
│  [ Vis stikket ]              │
├───────────────────────────────┤
│ [ Spill neste ]  [ Øv på tema ]│
└───────────────────────────────┘
```

På PC vises bordet til venstre og forklaring/analyse som en fast kolonne til høyre.

### Prinsipper
- **Én ting å se på om gangen:** bordet er i fokus, forklaringer kommer når du ber om dem.
- **Lær mens du byr:** forklaringen vises *før* du forplikter deg – det er hele poenget.
- **Ærlig tilbakemelding:** riktig/akseptabelt/feil, alltid med en kort begrunnelse
  i vanlig norsk, ikke bare et fasitbud.
- **Bevegelse bare når du gjør noe:** budkortet som løftes, kortet som spilles til
  bordet, stikket som samles. Ingen pynteanimasjoner. Respekterer «redusert bevegelse».
- Tilgjengelighet: store trykkflater (min. 44 px), tydelig tastaturfokus på PC,
  god kontrast, fargesymboler alltid med symbol (ikke bare farge).

---

## 7. Byggeplan i faser

Hver fase gir noe du kan bruke med en gang.

**Fase 0 – Grunnmur (liten)**
- Prosjektoppsett, design-tokens, komponentene Kort, Hånd og Bord.
- Automatisk publisering til GitHub Pages.
- *Resultat:* appen ligger på nett, viser en tilfeldig utdelt hånd med hp-telling.

**Fase 1 – Budøvelser (første virkelig nyttige versjon)**
- Utdeling med temaer (f.eks. «hender der du åpner 1NT»).
- Budmotor for budgivning uten innmelding: åpningsbud, svar, gjenmelding,
  1NT-sekvenser (Stayman, overføringer), sterk 2♣, svake tobud.
- Budboks med forklaring før du sender, robotmakker, fasit-gjennomgang.
- Double dummy-tabell for «beste kontrakt».

**Fase 2 – Spill hele spill**
- Spillmotor (følge farge, stikk, poengberegning).
- DDS i WebAssembly, robotspill, kort-for-kort-analyse med tidslinje.

**Fase 3 – Spilleføringsoppgaver og utspill**
- Format for oppgaver + de første ~30 håndlagde oppgavene fordelt på teknikker.
- Utspillsøvelser.

**Fase 4 – Teori og fremgang**
- Korte interaktive leksjoner, statistikk per tema, «øv mer på dette».
- PWA: installerbar og offline.

**Fase 5 – Videre (senere)**
- Konkurransebudgivning (innmeldinger, opplysningsdobling, overmeldinger).
- Flere budsystemer / tilpasning til nøyaktig det du bruker på Funbridge.
- Importere egne spill (PBN-format) for å analysere dem.

---

## 8. Neste steg
1. Send skjermbilde eller navn på budsystemet ditt i Funbridge.
2. (Valgfritt) En rask klikkbar designskisse av budboksen og bordet som artefakt.
3. Start på fase 0 og 1 i dette repoet.
