# Glóbus pro základní školy

Webová aplikace, která na 3D glóbusu ukazuje a vysvětluje zeměpis dětem základních škol. Umí přepínat mapy, vysvětluje světové strany, poledníky a rovnoběžky, hledá místa podle názvu nebo souřadnic, krok za krokem počítá časový rozdíl dvou míst a ukazuje zeměpisné rekordy se zkoušením.

Aplikace je zveřejněná na https://rschone.github.io/globus/. Nové úpravy se tam dostanou až po ručním zveřejnění.

## Mapy

| Téma | Mapy |
|---|---|
| Povrch a nitro Země | terén, litosférické desky, zemětřesení a sopky |
| Podnebí | podnebné pásy, teplota, srážky |
| Voda | oceány, vodstvo a mořské proudy |
| Živá příroda | přírodní krajiny |
| Lidé a státy | státy, časová pásma, hustota zalidnění |
| Celá Země | snímek z vesmíru, noční světla |

## Spuštění

Potřebujete Node.js (publikační workflow používá verzi 24).

```shell
npm install
npm run dev       # vývojový server, otevře prohlížeč
npm test          # testy
npm run build     # sestaví web do složky dist/
npm run preview   # zobrazí sestavený web
```

Prohlížeč musí podporovat WebGL.

## Dokumentace

Podrobná dokumentace pro vývojáře a AI agenty je anglicky v [docs/agentic/README.md](docs/agentic/README.md).
