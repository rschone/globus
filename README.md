# Glóbus pro základní školy

Webová aplikace, která na 3D glóbusu ukazuje a vysvětluje zeměpis dětem základních škol. Umí přepínat mapy (terén, voda a mořské proudy, státy, časová pásma, podnebné pásy, litosférické desky, snímek z vesmíru), vysvětluje světové strany, poledníky a rovnoběžky, hledá místa podle názvu nebo souřadnic, krok za krokem počítá časový rozdíl dvou míst a ukazuje zeměpisné rekordy se zkoušením.

Aplikace zatím běží jen lokálně, na webu zveřejněná není.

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
