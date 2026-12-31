import { CatmullRomCurve3, Vector3 } from 'three'
import { fromXYZ, toXYZ } from '../geo.js'

const c = (id, name, warm, rank, path, text) => ({ id, name, warm, rank, path, text })

export const currents = [
  c('golf', 'Golfský proud', true, 1, [[24, -82], [24.6, -80], [27.5, -79.6], [31.5, -78.5], [35, -74.5], [38, -68], [40, -60], [41.5, -52], [43, -45]],
    'Nese teplou vodu z Mexického zálivu; se svým pokračováním otepluje Evropu.'),
  c('severoatlantsky', 'Severoatlantský proud', true, 2, [[44, -41], [47, -33], [50, -25], [53, -19], [57, -14], [60, -8]],
    'Pokračování Golfského proudu: díky němu je v západní Evropě mírná zima.'),
  c('norsky', 'Norský proud', true, 3, [[61, -2], [63, 3], [66, 6], [69, 11], [71.5, 19], [72.5, 29], [73, 38]],
    'Přivádí teplejší vodu k Norsku, takže tamní přístavy v zimě nezamrzají.'),
  c('labradorsky', 'Labradorský proud', false, 2, [[66, -59], [62, -61.5], [58, -58.5], [54, -53], [50, -50], [46, -47.5], [43, -50]],
    'Nese z Arktidy studenou vodu a ledovce; u Newfoundlandu při setkání s Golfským proudem vznikají mlhy.'),
  c('vychodogronsky', 'Východogrónský proud', false, 3, [[79, -5], [75, -11], [71, -17.5], [68, -25], [65, -34], [61.5, -40], [58.5, -43.5]],
    'Odnáší ze Severního ledového oceánu studenou vodu a kry podél Grónska na jih.'),
  c('kanarsky', 'Kanárský proud', false, 2, [[41, -12], [36, -12], [31, -12.5], [26, -16.5], [21, -19], [15, -20]],
    'Ochlazuje pobřeží severozápadní Afriky, kde je proto velmi sucho.'),
  c('rovnikovy-s-atlantik', 'Severní rovníkový proud (Atlantik)', true, 3, [[15, -23], [13, -33], [13, -43], [14, -51], [16, -58]],
    'Pasáty ho ženou od Afriky ke Karibiku.'),
  c('rovnikovy-j-atlantik', 'Jižní rovníkový proud (Atlantik)', true, 3, [[-2, 6], [-3, -5], [-3, -16], [-4, -26], [-5, -33]],
    'Teče od Afriky k Brazílii, kde se rozděluje na dvě větve.'),
  c('brazilsky', 'Brazilský proud', true, 2, [[-9, -33], [-15, -37], [-21, -38.5], [-25.5, -43.5], [-30, -47], [-36, -51]],
    'Vede teplou vodu podél Brazílie na jih.'),
  c('falklandsky', 'Falklandský proud', false, 3, [[-54.5, -62], [-51, -56.5], [-47, -60], [-43, -59], [-39, -54.5]],
    'Studený proud od Antarktidy, který podél Argentiny míří na sever.'),
  c('benguelsky', 'Benguelský proud', false, 2, [[-34, 16], [-29, 13.5], [-23, 12], [-17, 10], [-12, 10.5], [-7, 9]],
    'Ochlazuje jihozápadní Afriku a pomáhá vzniku pouště Namib.'),
  c('guinejsky', 'Guinejský proud', true, 3, [[8, -16], [5, -11], [4, -6], [4, -1], [4.5, 3], [2.5, 7]],
    'Teplý proud, který teče na východ do Guinejského zálivu.'),
  c('kuro-sio', 'Kuro-šio', true, 1, [[16, 124.5], [21, 123], [24.5, 123.5], [28, 127.5], [30, 132], [32.5, 137.5], [34.5, 142.5], [36, 149]],
    'Japonský „Černý proud“: otepluje jižní Japonsko, podobně jako Golfský proud Evropu.'),
  c('oja-sio', 'Oja-šio', false, 2, [[53, 163], [50, 159], [46.5, 154], [43.5, 148.5], [41, 145], [39, 145]],
    'Studený proud bohatý na živiny; u Japonska se díky němu dobře loví ryby.'),
  c('severotichomorsky', 'Severotichomořský proud', true, 2, [[38, 153], [41, 165], [43, 179], [44, -165], [45, -150], [46, -136]],
    'Pokračování Kuro-šia, které nese vodu napříč Tichým oceánem k Americe.'),
  c('kalifornsky', 'Kalifornský proud', false, 2, [[46, -128], [41, -127], [35, -124], [29, -119], [23, -114.5], [19, -110]],
    'Kvůli němu je moře u Kalifornie chladné a u pobřeží bývají mlhy.'),
  c('aljassky', 'Aljašský proud', true, 3, [[50, -132], [54, -137], [57.5, -141], [59, -147], [57, -150.5], [54.5, -157], [51.5, -167]],
    'Přináší teplejší vodu k jižní Aljašce, takže tam přístavy nezamrzají.'),
  c('rovnikovy-s-tichy', 'Severní rovníkový proud (Tichý oceán)', true, 3, [[14, -108], [12, -132], [11, -156], [11, 180], [12, 155], [14, 130]],
    'Dlouhý proud hnaný pasáty od Ameriky k Filipínám.'),
  c('rovnikovy-j-tichy', 'Jižní rovníkový proud (Tichý oceán)', true, 3, [[-3, -92], [-4, -115], [-4, -140], [-4, -162], [-4, 178], [-3, 163]],
    'Pasáty jím hromadí teplou vodu na západě Tichého oceánu.'),
  c('vychodoaustralsky', 'Východoaustralský proud', true, 2, [[-18, 153.5], [-24, 155], [-29, 154.5], [-33.5, 153], [-38, 151], [-41, 153]],
    'Vede teplou vodu od Velkého bariérového útesu na jih.'),
  c('peruansky', 'Peruánský (Humboldtův) proud', false, 1, [[-44, -77], [-37, -75], [-30, -73], [-22, -72], [-16, -77], [-9, -81.5], [-3, -83]],
    'Studená voda plná živin dává bohaté rybolovy; pobřeží Peru a Chile je suché.'),
  c('zapadoaustralsky', 'Západoaustralský proud', false, 3, [[-35, 111], [-31, 111.5], [-26, 110], [-21, 108.5], [-16, 104]],
    'Studený proud, který přispívá k suchu na západě Austrálie.'),
  c('mosambicky', 'Mosambický a Střelkový proud', true, 2, [[-12, 42.5], [-17, 41], [-23, 37.5], [-28, 34], [-32.5, 30.5], [-35.5, 25], [-37.5, 19]],
    'Vede teplou vodu podél jihovýchodní Afriky na jihozápad.'),
  c('rovnikovy-s-indicky', 'Severní rovníkový proud (Indický oceán)', true, 3, [[7.5, 92], [4, 83], [4.5, 72], [6, 62], [7, 53]],
    'Takto teče v zimě; v létě ho letní monzun otočí opačným směrem.'),
  c('rovnikovy-j-indicky', 'Jižní rovníkový proud (Indický oceán)', true, 3, [[-11, 108], [-13, 92], [-13, 76], [-13, 62], [-12, 52]],
    'Teče po celý rok od Austrálie k Madagaskaru.'),
  c('zapadni-prihon', 'Západní příhon (Antarktický cirkumpolární proud)', false, 1,
    [[-50, -30], [-48, 8], [-50, 45], [-52, 82], [-54, 118], [-56, 153], [-57, -172], [-57, -137], [-58, -102], [-58.5, -66], [-52, -46]],
    'Nejmohutnější proud světa obíhá kolem Antarktidy a spojuje oceány.'),
]

/** A smooth line through the control points as [lat, lon]; computed in 3D, so the 180th meridian is no seam. */
export function smooth(path, perSegment = 16) {
  const curve = new CatmullRomCurve3(path.map(([lat, lon]) => new Vector3(...toXYZ(lat, lon))), false, 'centripetal')
  return curve.getPoints((path.length - 1) * perSegment).map((v) => {
    const { lat, lon } = fromXYZ(v.toArray())
    return [lat, lon]
  })
}

export const sources = [
  'https://cs.wikipedia.org/wiki/Mo%C5%99sk%C3%BD_proud',
  'https://cs.wikipedia.org/wiki/Kan%C3%A1rsk%C3%BD_proud',
  'http://slovnik.cmes.cz/heslo/2933',
  'http://slovnik.cmes.cz/heslo/2980',
  'https://cimss.ssec.wisc.edu/sage/oceanography/lesson3/JScurrents.htm',
  'https://en.wikipedia.org/wiki/Norwegian_Current',
  'https://en.wikipedia.org/wiki/North_Atlantic_Current',
  'https://en.wikipedia.org/wiki/East_Greenland_Current',
  'https://en.wikipedia.org/wiki/North_Pacific_Current',
  'https://en.wikipedia.org/wiki/Mozambique_Current',
  'https://en.wikipedia.org/wiki/Alaska_Current',
]
