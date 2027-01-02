# Glóbus pro základní školy

Webová aplikace, která na 3D glóbusu ukazuje a vysvětluje zeměpis dětem základních škol.

**Vyzkoušejte ji: https://skolniglobus.cz/** Běží v prohlížeči na počítači, tabletu i telefonu, bez instalace a bez přihlášení.

## Co umí

- **Mapy:** 13 map podle témat, s vysvětlivkami a přiblížením do detailu.
- **Poledníky a rovnoběžky:** najde zadaný poledník nebo rovnoběžku a vysvětlí je. Směry ukazuje růžice světových stran.
- **Najdi místo:** hledá podle názvu i souřadnic, u míst je odkaz na Wikipedii a vzdálenost k pólům.
- **Časový rozdíl:** krok za krokem spočítá rozdíl dvou míst, i s letním časem a výjimkami.
- **Rekordy:** nejvyšší hory, nejhlubší jezera a další žebříčky, také se zkoušením. Žebříčky států se ukazují na mapě států.
- **Vesmír:** proč je den a noc a proč se střídají roční období, kudy jde Slunce po obloze. Čas jde posouvat a pouštět.
- **Úlohy:** devět hotových sad otázek, sestavení sady podle tématu a oblasti a stavebnice vlastních, do které jde přidat i místo nalezené na glóbu. Hledá se na glóbu, vybírá z možností (i víc správných odpovědí najednou), tipuje číslo, řadí nebo hádá podle nápověd. Sada se hraje samostatně přes odkaz, nebo v týmech na projektoru. Za otázku je nejvýš 100 bodů a na konci je vidět i průměr v procentech. Otázka může začínat na určeném místě glóbu, zvýraznit řeku nebo ukázat hranice států.
- **Pohodlí:** tři velikosti písma (hodí se na projektor) a rozložení přizpůsobené telefonu.

## Mapy

| Téma | Mapy |
|---|---|
| Povrch a nitro Země | terén, litosférické desky, zemětřesení a sopky |
| Podnebí | podnebné pásy, teplota v lednu a v červenci, roční srážky |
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

Živá hra potřebuje vlastní malý server na Cloudflare a na zveřejněném webu je jen tehdy, když je tento server nastavený ([nasazení a vypnutí](docs/agentic/howto/deploy-the-live-game.md)); zakládat hry můžou jen učitelé, které přidal správce (přihlášení je v záložce Úlohy pod sadami). Učitel může o přístup požádat ve formuláři u přihlášení; po schválení mu klíč přijde e-mailem, pokud je odesílání nastavené, jinak mu ho předá správce. Na vlastním počítači se server spustí příkazem `cd server && npm install && npm run dev` ([návod](docs/agentic/howto/run-the-live-game.md)).

Prohlížeč musí podporovat WebGL.

## Nápady a návrhy

Budeme rádi za každý nápad nebo návrh na zlepšení, napište ho do [Issues](https://github.com/rschone/globus/issues).

## Zdroje a licence dat

Mapy vycházejí z volně dostupných dat, například Natural Earth, NASA, USGS, NOAA, WorldPop a Climatic Research Unit. Úplný seznam s licencemi je v aplikaci pod odkazem O aplikaci a v [přehledu zdrojů](docs/agentic/howto/rebuild-data.md#sources). Data o teplotě, srážkách a časových pásmech jsou odvozená z databází pod licencí ODbL a pod stejnou licencí je nabízíme dál.

## Zveřejnění

Nahrání změn do repozitáře web nezmění. Nová verze se zveřejňuje ručně spuštěným workflow, postup je v [návodu](docs/agentic/howto/publish.md).

## Dokumentace

Podrobná dokumentace pro vývojáře a AI agenty je anglicky v [docs/agentic/README.md](docs/agentic/README.md).
