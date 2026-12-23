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

Appen følger budsystemet ditt fra Funbridge, hentet fra skjermbilder av innstillingene.
Hele systemet står i [BUDSYSTEM.md](BUDSYSTEM.md).

Kort sagt: 5-korts major, 1♦ lover 4 kort, 11 hp for å åpne, 1NT 15–17, sterk 2♣
(18–23), Multi 2♦, svake 2♥/2♠, 2NT 20–21, Stayman og overføringer (også til minor),
Smolen, ess-svar på 2♣, Blackwood 30/41, negativ dobling og supportdobling.
Det brukes ikke 2/1-utgangskrav, 4. farge krav, splinter, Michaels eller omvendt minor.

Budsystemet ligger i egne datafiler, så det er lett å justere senere.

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

### 3.2 Spill hele spill – med gjennomgang etterpå
Du byr og spiller et helt spill fra start til slutt, som på Funbridge. Etterpå får du
**én samlet gjennomgang av både budrunden og spilleføringen i akkurat det spillet**.

**Under spillet**
- Bud og spill mot tre roboter. Du sitter Syd. Blir makker spillefører, spiller du
  begge hendene, slik at du alltid får øve på spilleføring.
- Du velger hvor mye hjelp du vil ha mens du spiller:
  - **Med hjelp:** budforklaringer i budboksen, som i budøvelsene.
  - **Uten hjelp («som på Funbridge»):** ingen forklaringer eller hint underveis. Du
    får bare tilbakemelding etterpå. Robotenes bud kan du fortsatt trykke på for å se
    hva de betyr, som på Funbridge.
- Du kan når som helst trykke «Gi opp resten» (claim) eller la appen spille ferdig.

**Gjennomgang etterpå – samme spill, i rekkefølge**
1. **Oppsummering:** kontrakt, resultat, hva som var mulig (beste kontrakt og «par»),
   og de 2–3 viktigste tipsene fra spillet øverst.
2. **Budrunden:** hele budrunden vist bud for bud med alle fire hender synlige. Hvert
   av budene dine får riktig / akseptabelt / feil og en kort begrunnelse. Der du bød
   feil, vises det anbefalte budet og hvordan budrunden kunne fortsatt
   (f.eks. «Med 3♥ hadde makker meldt 4♥»).
3. **Utspill og plan:** var utspillet bra? Som spillefører: hvor mange sikre stikk
   og tapere hadde du, og hva burde planen vært («Trumf ruter-taperen på blindemann
   før du trekker trumf»)?
4. **Spilleføringen stikk for stikk:** en tidslinje du kan spole frem og tilbake.
   Kort som kostet stikk markeres, med det bedre kortet og en forklaring. Analysen
   skiller mellom klare feil og kort som bare var dårlige med akkurat denne
   fordelingen.
5. **Hva nå?**
   - **Spill samme spill på nytt:** prøv igjen med det du har lært (samme kort,
     samme roboter).
   - **Øv på temaet:** f.eks. 5 budøvelser om «høyning med 4-korts støtte».
   - **Neste spill.**

Alle spill lagres i en **spillhistorikk**, så du kan gå tilbake og se gjennomgangen
igjen senere.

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
│ Gjennomgang         4♠ av S  =│
│ 10 stikk – 11 var mulig       │
├───────────────────────────────┤
│ Viktigst fra dette spillet    │
│  • Høyn til 3♠ med 4-korts    │
│    støtte og 11 hp            │
│  • Trumf tapere før du        │
│    trekker trumf              │
├───────────────────────────────┤
│ Budrunden          [ Vis alt ]│
│  ✓ 1♠   Riktig                │
│  ! 2♠   Akseptabelt – 3♠ var  │
│         bedre med 4-korts     │
│         støtte og 11 hp.      │
├───────────────────────────────┤
│ Spilleføringen  [ Tidslinje ] │
│  Stikk 3: ♦K kostet et stikk. │
│  Bedre: trumf ruter-taperen   │
│  på blindemann først.         │
├───────────────────────────────┤
│ [ Spill på nytt ] [ Neste ]   │
│ [ Øv på temaet ]              │
└───────────────────────────────┘
```

På PC vises bordet til venstre og forklaring/analyse som en fast kolonne til høyre.

### Oppdatert etter designskissen
Skisse: https://claude.ai/artifact/WNm3pqor2SK1XPFa4R937A (privat lenke).
- **Alt på én skjerm, uten scrolling:** bordet fyller skjermen, og budboksen ligger i bunnen.
  Forklaringen dukker opp som et kort over bordet. Gjennomgangen er delt i fanene
  Tips, Budrunden og Spilleføringen.
- **Ekte bord:** filtbord med treramme. Kortene vifter seg ut i hånden, og spilte kort
  legges på bordet.
- **Kortbakside med selburose:** åttebladet stjerne i hvitt og messing på dyp rød bunn,
  med ramme.
- **Budboks av tre:** trinn-faner, budkort med hele budet (f.eks. «1♠») og grønn Pass,
  rød Dobl og blå Redobl, som i en ekte budboks. Kortet du velger, løftes og vippes opp
  på bordet.
- **Bevegelse:** kortene deles ut med animasjon, og robotenes budkort glir inn fra
  plassen sin. Animasjonene slås av når «redusert bevegelse» er på.
- Kortene bruker norske valører: E, K, D, Kn.

### Prinsipper
- **Én ting å se på om gangen:** bordet er i fokus, forklaringer kommer når du ber om dem.
- **Lær mens du byr – eller test deg selv:** i øvelser vises forklaringen *før* du
  forplikter deg. I «uten hjelp» spiller du som på Funbridge og lærer av gjennomgangen etterpå.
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

**Fase 2 – Spill hele spill med gjennomgang**
- Spillmotor (følge farge, stikk, poengberegning).
- DDS i WebAssembly, robotspill.
- Valg mellom «med hjelp» og «uten hjelp» under spillet.
- Samlet gjennomgang av budrunden og spilleføringen i samme spill: oppsummering,
  bud for bud, utspill og plan, tidslinje stikk for stikk.
- «Spill samme spill på nytt» og spillhistorikk.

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

## 8. Status

- **Fase 0 – ferdig:** Vite + React + TypeScript, design-tokens, bord med vifte-hender og
  utdelingsanimasjon, selburose-kort, publisering via GitHub Actions.
- **Fase 1 – første versjon ferdig:** budmotor for budgivning uten innmelding (åpninger, svar
  på 1 i farge, 1NT med Stayman/overføringer/Smolen, 2♣ med ess-svar, Multi, svake tobud,
  2NT, åpners gjenmelding, Blackwood 30/41) og vurderingsbud for resten. Fem øvingstemaer,
  budboks med forklaring før du melder, tilbakemelding etter hvert bud og gjennomgang.
  Motstanderne er stille i denne versjonen.
- **Fase 2 – første versjon ferdig:** spill kortene etter budrunden (du spiller både
  spilleførers og blindemanns kort). Robotene spiller motspill etter vanlige regler
  (utspill, annenhånd lavt, tredjehånd høyt, dekke honnør) og ser bare det en motspiller
  ser. Double dummy-analyse med DDS (`bridge-dds`, WebAssembly i en bakgrunnstråd):
  kort som kostet stikk, gaver fra motspillet, beste kontrakt, DD-tabell, hint underveis
  og «spill resten for meg». Planen (sikre stikk / tapere) vises i gjennomgangen.

- **Fase 3 – første versjon ferdig:**
  - Seks spilleføringsoppgaver, én per teknikk: trumfe tapere, maske, spare innkomster, holde tilbake, kaste tapere og unngå blokkering. Motspillet spiller perfekt, og DDS sjekker hvert kort, så du kan ta tilbake et kort som lar motspillet beite. Alle oppgavene er sjekket med DDS i testene.
  - Utspillsøvelser der Øst/Vest melder seg til en kontrakt med budmotoren. DDS viser hvor mange stikk hvert utspill gir, og du får standardutspillet med begrunnelse.
  - Seks korte leksjoner (åpning, svar, 1NT, spilleplan, teknikker, utspill), som lenker til øvelsene. Eksemplene er sjekket mot budmotoren.
  - Spillhistorikk med PBN-eksport.

- **Innstillinger:** motstandernes nivå (lett, middels, sterk – sterk prøver kortene i mange
  mulige fordelinger av kortene den ikke ser), valg i budsystemet (se BUDSYSTEM.md, avsnitt 7)
  og hjelp.

- **Leksjon om markeringer** (fordeling og oppmuntring, standard «norsk fordeling»).
- **Motstandere som melder** (innmelding, dobling og konkurranse), med øvelsene «Meld inn» og «De melder inn».
- **Motspill:** når Øst eller Vest får kontrakten, spiller du Syd med Nord som robotmakker. Makker markerer
  og leser markeringene dine (hender som ikke passer med kortet ditt, tas sjeldnere med når makker tenker),
  roboten som er spillefører ser bare sine to hender, og analysen vurderer kortene dine ut fra det du kunne se.
  Øvelsen «Motspill» gir helst kontrakter som kan beites.
- **Feilene dine:** klare feil i budrunden og kort som var reelle feil ut fra det du kunne se, lagres på enheten.
  Du møter stillingen igjen, og feilen er lært etter to riktige svar på to forskjellige dager. Uflaks og
  grensesaker tas ikke med. Feil i tidligere spill hentes fra historikken.

## 9. Neste steg
1. ~~Send skjermbilde av budsystemet i Funbridge~~ – gjort, se BUDSYSTEM.md.
2. (Valgfritt) En rask klikkbar designskisse av budboksen og bordet som artefakt.
3. Start på fase 0 og 1 i dette repoet.
