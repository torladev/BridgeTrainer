# BridgeTrainer

Øvingsapp for bridge på norsk. Du byr med en robot som makker, ser hva hvert bud betyr
før du melder det, og får en gjennomgang etterpå. Budsystemet følger Funbridge-innstillingene
(se [docs/BUDSYSTEM.md](docs/BUDSYSTEM.md)). Planen står i [docs/PLAN.md](docs/PLAN.md).

## Kom i gang

```bash
npm install
npm run dev      # utviklingsserver
npm test         # tester av budmotoren
npm run build    # bygg til dist/
```

## Oppbygning

- `src/engine/` – kort, utdeling, håndvurdering og budgivningsregler
- `src/bidding/system.ts` – budsystemet som regler (betydning, hva budet viser, hvilke hender som melder det)
- `src/bidding/engine.ts` – robotbud, forklaringer og vurdering av dine bud
- `src/bidding/practice.ts` – øvingstemaer og utdeling
- `src/play/` – kortspillet, robotene (motspill, spillefører og makker) og analyse med DDS (double dummy-løseren
  [bridge-dds](https://github.com/bookchris/bridge-dds-js), Apache-2.0, kjører i en bakgrunnstråd)
- `src/ui/` – bordet, budboksen, spillebordet, gjennomgangen og startsiden
- `src/sw.js` – lagrer appen på enheten, så den virker uten nett (fillisten fylles inn av `vite.config.ts`)

## Lisenser for tredjeparts kode

Appen bruker DDS via bridge-dds (Apache-2.0) og React (MIT), og skriftene Young Serif og
Atkinson Hyperlegible (OFL-1.1). Lisenstekstene ligger i
[public/THIRD_PARTY_LICENSES.txt](public/THIRD_PARTY_LICENSES.txt), og publiseres sammen
med appen. Den kan også åpnes fra «Om appen» på startsiden.

## Publisering

`.github/workflows/deploy.yml` bygger og publiserer appen til GitHub Pages ved hver endring
på `main`. Første gang må Pages slås på: Settings → Pages → Source: GitHub Actions.
Med en gratis GitHub-konto må repoet være offentlig for at Pages skal virke.
