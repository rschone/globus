// The "why" questions about space: data for small experiments, one control each. No DOM, no three.js.
// Sources are listed in the docs.

/** Main sequence stars to interpolate between: mass and radius in Suns, surface temperature in kelvins. */
export const STARS = [
  { mass: 0.1, radius: 0.13, kelvin: 2800 }, { mass: 0.6, radius: 0.51, kelvin: 3800 }, { mass: 1, radius: 1, kelvin: 5780 },
  { mass: 2.1, radius: 1.7, kelvin: 8600 }, { mass: 6.5, radius: 3.8, kelvin: 16400 }, { mass: 18, radius: 7.4, kelvin: 30000 },
  { mass: 40, radius: 10.5, kelvin: 39000 },
]
export const UNIVERSE_GYR = 13.8
/** Rough time on the main sequence in billions of years; the heaviest stars still live a few million. */
export const lifetimeGyr = (mass) => Math.max(10 * mass ** -2.5, 0.003)
/** What is left, by the mass at birth; the first limit that is not exceeded counts. The limits are not sharp. */
export const ENDS = [
  { upTo: 0.25, id: 'dim', text: 'Vydrží déle, než je starý vesmír. Nakonec by pomalu vyhasl jako bílý trpaslík.' },
  { upTo: 8, id: 'white', text: 'Nafoukne se v červeného obra, odhodí obal a zůstane bílý trpaslík.' },
  { upTo: 20, id: 'neutron', text: 'Vybuchne jako supernova a zůstane neutronová hvězda.' },
  { upTo: Infinity, id: 'hole', text: 'Skončí zhroucením, často výbuchem supernovy, a zůstane černá díra.' },
]
export const COLOURS = [
  { below: 3900, name: 'oranžovočervená', colour: '#ff8a4c' }, { below: 5300, name: 'oranžová', colour: '#ffb46b' },
  { below: 6500, name: 'žlutobílá', colour: '#fff0c2' }, { below: 10000, name: 'bílá', colour: '#f4f6ff' }, { below: Infinity, name: 'modrobílá', colour: '#a8c2ff' },
]

/** Temperature in the young disc in kelvins at `au` from the Sun; a simple model. */
export const discKelvin = (au) => 280 / Math.sqrt(au)
export const ICE_KELVIN = 170
/** Where water freezes in that model, about 2.7 au. */
export const SNOW_LINE_AU = (280 / ICE_KELVIN) ** 2

/** How many times faster a cloud turns after shrinking to `size` (1 is the start): the skater's rule. */
export const spinUp = (size) => 1 / size ** 2

export const WHY = [
  {
    id: 'stars',
    question: 'Jak se vyvíjejí různě hmotné hvězdy?',
    guess: { text: 'Která hvězda vydrží svítit nejdéle?', options: ['Stejně těžká jako Slunce', 'Lehká', 'Nejtěžší, protože má nejvíc paliva'], correct: 1 },
    answer: 'Těžká hvězda má víc paliva, ale spotřebovává ho mnohem rychleji. Proto zanikne první a lehká hvězda svítí nejdéle.',
    control: { kind: 'slider', label: 'Hmotnost hvězdy', unit: 'Sluncí', min: 0.1, max: 40, start: 1, log: true },
    changes: 'Mění se barva, velikost, délka života a konec hvězdy. Všechny hvězdy běží podle stejných hodin.',
    uncertain: 'Hranice mezi konci nejsou ostré. Záleží i na složení hvězdy a na tom, jestli má blízkou sousedku.',
    note: 'Velikosti hvězd a čas neodpovídají skutečnosti.',
  },
  {
    id: 'snowline',
    question: 'Proč jsou blízké planety kamenné a vzdálené plynné?',
    guess: { text: 'Co mohlo u mladého Slunce zůstat pevné?', options: ['Jen led', 'Nic, všechno bylo plynné', 'Jen kámen a kov'], correct: 2 },
    answer: 'Blízko Slunce bylo horko a pevné zůstaly jen kámen a kov. Dál zamrzla i voda, jádra planet vyrostla velká a udržela plyn.',
    control: { kind: 'drag', label: 'Posuň zrnko diskem', unit: 'au', min: 0.3, max: 30, start: 1, log: true },
    changes: 'Mění se teplota a to, co je na zrnku pevné. Za sněžnou čárou přibude led.',
    // Where the planets are today, for the marks on the disc.
    marks: [{ name: 'Země', au: 1 }, { name: 'Jupiter', au: 5.2 }, { name: 'Saturn', au: 9.5 }, { name: 'Uran', au: 19.2 }, { name: 'Neptun', au: 30 }],
    extra: 'Uran a Neptun obsahují hodně ledu. Říká se jim ledoví obři.',
    uncertain: 'Sněžná čára se časem posouvala. U jiných hvězd jsou obří planety těsně u hvězdy, planety se tedy mohou stěhovat.',
    note: 'Teplota v disku je zjednodušený model.',
  },
  {
    id: 'spin',
    question: 'Proč obíhají planety stejným směrem?',
    guess: { text: 'Co se stane s pomalu se točícím oblakem, když se smrští?', options: ['Roztočí se rychleji a zploští', 'Zastaví se', 'Začne se točit na druhou stranu'], correct: 0 },
    answer: 'Oblak se při smršťování roztočil jako krasobruslařka, která přitáhne ruce, a zploštil se do disku. Planety vznikly v disku, proto všechny obíhají stejným směrem a skoro v jedné rovině.',
    control: { kind: 'slider', label: 'Velikost oblaku', unit: '%', min: 20, max: 100, start: 100 },
    changes: 'Menší oblak se točí rychleji a je plošší. Poloviční velikost znamená čtyřikrát rychlejší otáčení.',
    extra: 'Kolem své osy se ale všechny netočí stejně: Venuše se otáčí pomalu a pozpátku, Uran leží na boku.',
    uncertain: 'Proč se Venuše a Uran liší, se přesně neví. Možná za to mohly srážky nebo slapové síly, tedy přitažlivost Slunce, která planetu natahuje.',
    note: 'Velikost oblaku i rychlost otáčení jsou jen ukázka.',
  },
  {
    id: 'falling',
    question: 'Proč planety nespadnou do Slunce?',
    guess: { text: 'Co by se stalo, kdyby se Země na dráze úplně zastavila?', options: ['Zůstala by stát na místě', 'Odletěla by pryč', 'Spadla by do Slunce'], correct: 2 },
    answer: 'Planeta ke Slunci pořád padá, ale zároveň letí tak rychle do strany, že ho míjí. Tomu říkáme oběh.',
    control: { kind: 'slider', label: 'Rychlost do strany', unit: 'km/s', min: 0, max: 45, start: 29.8, step: 0.1 },
    changes: 'Mění se tvar dráhy: pád, protáhlá elipsa, kruh při 29,8 km/s a od 42,1 km/s únik pryč.',
    circular: 29.8,
    escape: 42.1,
    // Free fall from rest at Earth's distance.
    fallDays: 65,
    uncertain: 'Model počítá jen se Sluncem. Ostatní planety dráhu trochu postrkují.',
    note: 'Slunce a Země jsou nakreslené zvětšené.',
  },
  {
    id: 'eclipse',
    question: 'Proč není zatmění Slunce každý měsíc?',
    guess: { text: 'Měsíc obejde Zemi každý měsíc. Proč Slunce nezakryje pokaždé?', options: ['Je moc malý', 'Jeho dráha je skloněná', 'Zakryje ho, ale jen v noci'], correct: 1 },
    answer: 'Dráha Měsíce je proti dráze Země skloněná asi o 5°. Měsíc proto většinou projde nad Sluncem nebo pod ním.',
    control: { kind: 'slider', label: 'Měsíc roku při novu', unit: '', min: 0, max: 11, start: 0, step: 1 },
    changes: 'Měsíční stín Zemi mine, nebo zasáhne. Zasáhnout může jen ve dvou krátkých obdobích roku, asi půl roku od sebe.',
    tiltDeg: 5.1,
    // The Sun is about this many times wider than the Moon and this many times farther.
    ratio: 400,
    uncertain: 'Kdy přesně zatmění bude, se dá spočítat velmi přesně. Scéna ukazuje jen princip.',
    note: 'Sklon je zvětšený a velikosti neodpovídají skutečnosti. Scéna neukazuje skutečné datum zatmění.',
  },
  {
    id: 'moonface',
    question: 'Proč vidíme stále stejnou stranu Měsíce?',
    guess: { text: 'Otáčí se Měsíc kolem své osy?', options: ['Ano, jednou za jeden oběh kolem Země', 'Ne, vůbec', 'Ano, jednou za den'], correct: 0 },
    answer: 'Měsíc se otočí kolem osy právě jednou za jeden oběh. Zemská přitažlivost jeho dřívější rychlejší otáčení postupně zbrzdila.',
    control: { kind: 'slider', label: 'Otočky Měsíce za jeden oběh', unit: '', min: 0, max: 3, start: 1, step: 0.5 },
    changes: 'Značka na Měsíci míří k Zemi pořád jen tehdy, když je to právě jedna otočka.',
    orbitDays: 27.3,
    uncertain: 'Dráha není přesný kruh, takže se Měsíc trochu kolébá a ze Země je vidět o něco víc než polovina.',
    note: 'Velikosti a vzdálenost neodpovídají skutečnosti.',
  },
  {
    id: 'venus',
    question: 'Proč je na Venuši větší horko než na Merkuru?',
    guess: { text: 'Merkur je Slunci blíž. Kde je tepleji?', options: ['Na Merkuru', 'Na Venuši', 'Stejně'], correct: 1 },
    answer: 'Venuše má velmi hustou atmosféru hlavně z oxidu uhličitého, která teplo nepustí ven. Merkur atmosféru skoro nemá a v noci rychle vychladne.',
    control: { kind: 'toggle', label: 'Strana planety', options: ['Den', 'Noc'], start: 0 },
    changes: 'Na Merkuru teplota v noci prudce spadne, na Venuši zůstane skoro stejná.',
    // Sunlight is compared with what the Earth gets.
    planets: [{ id: 'mercury', au: 0.39, dayC: 430, nightC: -170, sunlight: 6.7 }, { id: 'venus', au: 0.72, dayC: 464, nightC: 464, sunlight: 1.9 }],
    uncertain: 'Kdy a jak Venuše přišla o vodu, se stále zkoumá.',
    note: 'Teploty jsou zaokrouhlené.',
  },
  {
    id: 'round',
    question: 'Proč jsou planety kulaté a malá tělesa ne?',
    guess: { text: 'Co dělá z velkého tělesa kouli?', options: ['Otáčení', 'Sluneční vítr', 'Jeho vlastní přitažlivost'], correct: 2 },
    answer: 'Velké těleso má tak silnou přitažlivost, že přemůže pevnost kamene a stáhne ho do koule. Malé těleso ji nepřemůže a zůstane hrbolaté.',
    control: { kind: 'slider', label: 'Průměr tělesa', unit: 'km', min: 20, max: 2000, start: 100, log: true },
    changes: 'Z hrbolaté „brambory“ se postupně stává koule.',
    // Between these diameters it depends on what the body is made of.
    roundFrom: { ice: 400, rock: 900 },
    examples: [{ name: 'Mimas (led)', km: 396, round: true }, { name: 'Vesta (kámen)', km: 520, round: false }, { name: 'Ceres (kámen a led)', km: 945, round: true }],
    uncertain: 'Přesná hranice neexistuje. Záleží na tom, z čeho těleso je a jaké mělo dějiny.',
    note: 'Tvary jsou zjednodušené.',
  },
  {
    id: 'craters',
    question: 'Proč má Měsíc tolik kráterů a Země tak málo?',
    guess: { text: 'Dopadalo na Zemi méně těles než na Měsíc?', options: ['Ne, ale Země stopy smazala', 'Ano, Měsíc ji chránil', 'Ano, Země je příliš malá'], correct: 0 },
    answer: 'Na Zemi krátery ničí voda, vítr a pohyb desek. Na Měsíci skoro nic takového není, a tak stopy zůstávají miliardy let.',
    control: { kind: 'toggle', label: 'Počasí a pohyb desek', options: ['Zapnuté', 'Vypnuté'], start: 0 },
    changes: 'Při stejných dopadech se na jedné polovině krátery ztrácejí a na druhé přibývají.',
    earthCraters: 'necelé dvě stovky známých',
    uncertain: 'Mnoho pozemských kráterů nejspíš ještě neznáme, hlavně pod mořem.',
    note: 'Čas je mnohonásobně zrychlený.',
  },
  {
    id: 'weight',
    question: 'Kolik by ukázala váha na jiných planetách?',
    guess: { text: 'Kde by váha ukázala nejvíc?', options: ['Na Marsu', 'Na Měsíci', 'Na Jupiteru'], correct: 2 },
    answer: 'Tvoje hmotnost se nemění, ale přitažlivost ano. Čím silnější je, tím víc ukáže váha.',
    control: { kind: 'slider', label: 'Váha na Zemi', unit: 'kg', min: 20, max: 100, start: 45, step: 1 },
    changes: 'U každého tělesa se přepočítá, co by tam ukázala váha.',
    // Times the Earth's gravity.
    gravity: { mercury: 0.38, venus: 0.91, earth: 1, moon: 0.17, mars: 0.38, jupiter: 2.4, saturn: 0.92, uranus: 0.89, neptune: 1.12, pluto: 0.07 },
    uncertain: 'Obří planety nemají pevný povrch. Údaj platí pro výšku v jejich mracích.',
    note: 'Obrázky těles nejsou ve stejném měřítku.',
  },
  {
    id: 'light',
    question: 'Jak dlouho k nám letí světlo ze Slunce?',
    guess: { text: 'Za jak dlouho doletí sluneční světlo na Zemi?', options: ['Asi za 8 minut', 'Hned', 'Asi za 1 den'], correct: 0 },
    answer: 'Světlo uletí asi 300 000 km za sekundu. Na Zemi mu to trvá asi 8 minut, k Neptunu asi 4 hodiny.',
    control: { kind: 'button', label: 'Vyslat světlo' },
    changes: 'Záblesk letí od Slunce a u každé planety se ukáže uplynulý čas.',
    secondsPerAu: 499,
    uncertain: 'Vzdálenosti planet od Slunce se během oběhu trochu mění.',
    note: 'Čas je zrychlený.',
  },
  {
    id: 'rings',
    question: 'Proč má Saturn prstence a ne další měsíc?',
    guess: { text: 'Co se stane s ledovým měsícem, který se k planetě moc přiblíží?', options: ['Spadne vcelku', 'Planeta ho roztrhá', 'Nic'], correct: 1 },
    answer: 'Blízko planety je její přitažlivost na přivrácené straně mnohem silnější než na odvrácené. Volně držené těleso roztrhá a kousky se tam ani nemohou spojit v měsíc.',
    control: { kind: 'slider', label: 'Vzdálenost měsíce od Saturnu', unit: 'poloměrů Saturnu', min: 1.2, max: 5, start: 4, step: 0.1 },
    changes: 'Pod mezí se měsíc rozpadne a rozprostře do prstence.',
    // The rings themselves reach about 2.3 radii; the exact limit depends on how dense and firm the moon is.
    limitRadii: 2.3,
    uncertain: 'Jak prstence vznikly a jak jsou staré, se neví. Odhady jdou od 100 milionů po miliardy let.',
    note: 'Velikost měsíce je zvětšená.',
  },
]
