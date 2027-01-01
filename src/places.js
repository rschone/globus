import land from './places/land.js'
import * as settlements from './places/settlements.js'
import water from './places/water.js'

// [name, lat, lon, rank, extra]; rank 1 is always labelled, 4 only when zoomed in close.
const raw = {
  continent: [
    ['Evropa', 52, 24, 1], ['Asie', 48, 92, 1], ['Afrika', 8, 20, 1], ['Severní Amerika', 47, -102, 1],
    ['Jižní Amerika', -12, -57, 1], ['Austrálie', -25, 134, 1], ['Antarktida', -82, 60, 1],
  ],
  ocean: [
    ['Tichý oceán', 5, -150, 1], ['Atlantský oceán', 28, -43, 1], ['Indický oceán', -24, 78, 1],
    ['Severní ledový oceán', 82, -165, 1], ['Jižní oceán', -62, 20, 1],
    ['Tichý oceán', 18, 158, 1, 'dup'], ['Atlantský oceán', -28, -15, 1, 'dup'], ['Jižní oceán', -62, -130, 1, 'dup'],
  ],
  sea: [
    ['Středozemní moře', 34.8, 18.5, 1], ['Karibské moře', 15, -75, 1], ['Arabské moře', 15, 64, 1],
    ['Bengálský záliv', 14, 88, 2], ['Mexický záliv', 25, -90, 1], ['Hudsonův záliv', 60, -86, 1],
    ['Severní moře', 56.3, 3, 2], ['Baltské moře', 57.5, 19.8, 2], ['Černé moře', 43.2, 34.5, 2],
    ['Rudé moře', 20.5, 38.3, 2], ['Norské moře', 68, 3, 2], ['Barentsovo moře', 74, 38, 2],
    ['Karské moře', 76, 72, 3], ['Moře Laptěvů', 76, 125, 3], ['Beringovo moře', 58, -177, 2],
    ['Ochotské moře', 54, 149, 2], ['Japonské moře', 40, 135, 2], ['Žluté moře', 36, 123.5, 3],
    ['Východočínské moře', 29, 125, 3], ['Jihočínské moře', 14, 115, 2], ['Filipínské moře', 18, 132, 3],
    ['Korálové moře', -17, 154, 2], ['Tasmanovo moře', -38, 161, 2], ['Perský záliv', 27, 51, 3],
    ['Jaderské moře', 42.7, 15.8, 3], ['Egejské moře', 38.4, 25.2, 3], ['Biskajský záliv', 45.5, -4.5, 3],
    ['Guinejský záliv', 1.5, 3, 2], ['Labradorské moře', 58, -54, 2], ['Grónské moře', 77, -4, 3],
    ['Weddellovo moře', -72, -43, 2], ['Rossovo moře', -75.5, -174, 2], ['Mosambický průliv', -18, 41, 3],
    ['Gibraltarský průliv', 35.96, -5.5, 4], ['Lamanšský průliv', 50, -1.8, 4], ['Beringův průliv', 65.9, -168.7, 4],
    ['Arafurské moře', -9.5, 135, 3], ['Azovské moře', 46, 36.7, 4], ['Botnický záliv', 62, 19.7, 4],
  ],
  river: [
    ['Nil', 22.5, 31.6, 1], ['Amazonka', -2.5, -57.5, 1], ['Kongo', 2, 22, 1], ['Niger', 14.7, -4.1, 2],
    ['Zambezi', -17.8, 25.3, 2], ['Oranje', -28.7, 20.5, 3], ['Mississippi', 34.5, -90.6, 1], ['Missouri', 47.6, -103, 2],
    ['Colorado', 36.2, -112.3, 3], ['Mackenzie', 64.5, -124.8, 2], ['Yukon', 64.7, -156, 2], ['Orinoko', 7.6, -66.2, 2],
    ['Paraná', -29, -59.5, 2], ['Volha', 48.7, 44.6, 1], ['Dunaj', 44, 23.5, 2], ['Rýn', 50, 7.9, 3],
    ['Labe', 53, 11.4, 3], ['Visla', 52.6, 19.5, 4], ['Odra', 52.6, 14.6, 4], ['Vltava', 49.4, 14.2, 4], ['Morava', 49.1, 17.4, 4], ['Ohře', 50.3, 13.4, 4], ['Sázava', 49.8, 15, 4], ['Dyje', 48.8, 16.4, 4], ['Svratka', 49.37, 16.4, 5],
    ['Dněpr', 49, 33.3, 3], ['Don', 49, 42.5, 3], ['Seina', 49, 1.5, 4], ['Temže', 51.5, -1, 4], ['Rhôna', 44.4, 4.7, 4],
    ['Tejo', 39.5, -8.3, 4], ['Pád', 45.05, 10.5, 4], ['Ob', 62, 67.5, 1], ['Jenisej', 63, 88.5, 1], ['Lena', 64, 126, 1],
    ['Amur', 49.5, 128.5, 2], ['Irtyš', 56, 74, 3], ['Chuang-che (Žlutá řeka)', 37.6, 111, 2],
    ['Jang-c’-ťiang (Dlouhá řeka)', 30, 113, 2], ['Mekong', 15, 105.4, 2], ['Ganga', 25.4, 85, 2],
    ['Indus', 28.6, 70, 2], ['Brahmaputra', 26.3, 91.5, 3], ['Eufrat', 34.5, 41, 3], ['Tigris', 34, 43.9, 3],
    ['Murray', -34.3, 141, 2], ['Darling', -31, 145, 3], ['Řeka svatého Vavřince', 45, -74.8, 3],
  ],
  lake: [
    ['Kaspické moře', 42, 50.6, 1, 'největší jezero světa'], ['Viktoriino jezero', -1, 33, 1], ['Tanganika', -6.2, 29.6, 2],
    ['Malawi', -12, 34.5, 2], ['Bajkal', 53.5, 108, 1, 'nejhlubší jezero světa'], ['Hořejší jezero', 47.7, -87.5, 2],
    ['Michiganské jezero', 43.8, -87, 3], ['Huronské jezero', 44.8, -82.4, 3], ['Erijské jezero', 42.2, -81.2, 4], ['Ontario', 43.7, -77.9, 4],
    ['Velké Medvědí jezero', 66, -121, 2], ['Velké Otročí jezero', 61.7, -114, 3], ['Winnipeg', 53.2, -98.3, 3],
    ['Titicaca', -15.8, -69.4, 2], ['Ladožské jezero', 60.8, 31.5, 2], ['Oněžské jezero', 61.7, 35.7, 3],
    ['Čadské jezero', 13.1, 14.5, 3], ['Balchaš', 46.2, 74.5, 3], ['Vänern', 58.9, 13.3, 4], ['Balaton', 46.85, 17.8, 4],
  ],
  range: [
    ['Himálaj', 28.6, 84, 1], ['Andy', -22, -67.5, 1], ['Skalnaté hory', 45, -112, 1], ['Alpy', 46.6, 10, 1],
    ['Karpaty', 47.6, 25, 2], ['Pyreneje', 42.7, 0.8, 3], ['Kavkaz', 42.8, 44.5, 2], ['Ural', 61, 59.3, 1],
    ['Skandinávské pohoří', 63.5, 12.5, 2], ['Atlas', 32.2, -5.5, 2], ['Appalačské pohoří', 38, -80, 2],
    ['Velké předělové pohoří', -29, 151.6, 2], ['Dračí hory', -29.5, 29.2, 3], ['Ťan-šan', 42, 79, 2], ['Altaj', 48.8, 88.5, 2],
    ['Kchun-lun-šan', 36, 84, 3], ['Tibetská náhorní plošina', 32.8, 88, 2], ['Hindúkuš', 35.6, 70.5, 3],
    ['Etiopská vysočina', 9.5, 39, 2], ['Brazilská vysočina', -16, -45.5, 2], ['Dekánská plošina', 17, 77, 2],
    ['Transantarktické pohoří', -84, 170, 2], ['Krkonoše', 50.75, 15.6, 4], ['Šumava', 48.95, 13.6, 4], ['Tatry', 49.18, 20.1, 4],
    ['Apeniny', 43, 12.9, 3], ['Dinárské hory', 43.9, 17, 3],
    ['Krušné hory', 50.55, 13.25, 5], ['Jeseníky', 50.05, 17.18, 5], ['Beskydy', 49.48, 18.38, 5], ['Orlické hory', 50.27, 16.45, 5],
    ['Českomoravská vrchovina', 49.45, 15.55, 5], ['Jizerské hory', 50.84, 15.27, 5], ['Český les', 49.6, 12.6, 5], ['Bílé Karpaty', 48.95, 17.8, 5],
    ['Brdy', 49.65, 13.85, 5],
  ],
  plain: [
    ['Amazonská nížina', -5, -65, 1], ['Východoevropská rovina', 55, 38, 1], ['Západosibiřská rovina', 60, 75, 1],
    ['Středosibiřská plošina', 64, 105, 2], ['Velké planiny', 42, -101.5, 2], ['Konžská pánev', -1, 21.5, 2],
    ['Indoganžská nížina', 26.8, 80.5, 3], ['Velká čínská nížina', 35, 116.5, 3], 
    ['Laplatská nížina', -33, -61, 2],
    ['Polabí', 50.12, 15.05, 5], ['Hornomoravský úval', 49.55, 17.3, 5], ['Dolnomoravský úval', 48.9, 17.2, 5], ['Třeboňská pánev', 49.05, 14.78, 5],
    ['Panonská nížina', 46.8, 20.0, 5], ['Severoněmecká nížina', 52.8, 11.5, 5], ['Pádská nížina', 45.2, 10.5, 5],
  ],
  desert: [
    ['Sahara', 23, 10, 1], ['Gobi', 43, 105, 1], ['Kalahari', -23, 22, 2], ['Namib', -23.5, 15.2, 3], ['Atacama', -23.8, -69.3, 2],
    ['Arabská poušť', 21, 49, 2], ['Velká Viktoriina poušť', -28.8, 128, 2], ['Velká písečná poušť', -20.5, 124, 3],
    ['Taklamakan', 39, 82.5, 2], ['Thár', 27, 71.5, 3], ['Karakum', 39.5, 60, 3],
  ],
  peak: [
    ['Mount Everest', 27.988, 86.925, 1, 8849], ['K2', 35.881, 76.513, 3, 8611], ['Kilimandžáro', -3.076, 37.353, 1, 5895],
    ['Mont Blanc', 45.833, 6.865, 2, 4808], ['Elbrus', 43.355, 42.439, 2, 5642], ['Aconcagua', -32.653, -70.011, 1, 6961],
    ['Denali', 63.069, -151.007, 1, 6190], ['Mount Kosciuszko', -36.456, 148.263, 2, 2228], ['Mount Vinson', -78.525, -85.617, 2, 4892],
    ['Fudži', 35.361, 138.728, 2, 3776], ['Sněžka', 50.736, 15.74, 4, 1603], ['Gerlachovský štít', 49.164, 20.134, 4, 2655],
    ['Praděd', 50.083, 17.231, 4, 1491], ['Mauna Kea', 19.821, -155.468, 2, 4207], ['Mount Cook', -43.595, 170.142, 3, 3724],
    ['Lysá hora', 49.546, 18.447, 5, 1323], ['Klínovec', 50.396, 12.968, 5, 1244], ['Králický Sněžník', 50.208, 16.848, 5, 1423], ['Plechý', 48.771, 13.857, 5, 1378],
    ['Velký Javor', 49.112, 13.133, 5, 1456], ['Zugspitze', 47.421, 10.985, 5, 2962], ['Grossglockner', 47.074, 12.695, 5, 3798], ['Matterhorn', 45.976, 7.659, 5, 4478],
    ['Triglav', 46.378, 13.837, 5, 2864], ['Etna', 37.751, 14.994, 5, 3357], ['Olymp', 40.086, 22.359, 5, 2917],
    ['Říp', 50.386, 14.29, 6, 459], ['Ještěd', 50.733, 14.985, 6, 1012], ['Milešovka', 50.555, 13.931, 6, 837], ['Boubín', 48.99, 13.817, 6, 1362],
  ],
  city: [
    ['Praha', 50.088, 14.42, 1], ['Brno', 49.195, 16.608, 4], ['Ostrava', 49.835, 18.29, 4], ['Plzeň', 49.747, 13.378, 4],
    ['Liberec', 50.77, 15.058, 4], ['Olomouc', 49.594, 17.251, 4], ['České Budějovice', 48.975, 14.474, 4],
    ['Hradec Králové', 50.21, 15.833, 4], ['Ústí nad Labem', 50.66, 14.04, 4], ['Pardubice', 50.038, 15.779, 4],
    ['Zlín', 49.227, 17.667, 4], ['Jihlava', 49.396, 15.591, 4], ['Karlovy Vary', 50.231, 12.872, 4],
    ['Vídeň', 48.208, 16.373, 3], ['Bratislava', 48.148, 17.107, 3], ['Berlín', 52.52, 13.405, 2], ['Varšava', 52.23, 21.012, 3],
    ['Budapešť', 47.498, 19.04, 3], ['Paříž', 48.857, 2.352, 2], ['Londýn', 51.507, -0.128, 1], ['Madrid', 40.417, -3.704, 2],
    ['Lisabon', 38.722, -9.139, 3], ['Řím', 41.903, 12.496, 2], ['Atény', 37.984, 23.728, 3], ['Istanbul', 41.01, 28.96, 3],
    ['Ankara', 39.933, 32.86, 3], ['Kyjev', 50.45, 30.523, 2], ['Moskva', 55.756, 37.617, 1], ['Petrohrad', 59.939, 30.316, 3],
    ['Stockholm', 59.329, 18.069, 2], ['Oslo', 59.914, 10.752, 3], ['Helsinky', 60.17, 24.938, 3], ['Kodaň', 55.676, 12.568, 3],
    ['Reykjavík', 64.147, -21.942, 1], ['Dublin', 53.35, -6.26, 3], ['Brusel', 50.85, 4.352, 4], ['Amsterdam', 52.368, 4.904, 4],
    ['Bern', 46.948, 7.447, 4], ['Káhira', 30.044, 31.236, 1], ['Lagos', 6.524, 3.379, 2], ['Nairobi', -1.292, 36.822, 1],
    ['Kapské Město', -33.925, 18.424, 1], ['Johannesburg', -26.204, 28.047, 3], ['Dakar', 14.693, -17.447, 2], ['Addis Abeba', 9.03, 38.74, 3],
    ['Dillí', 28.614, 77.209, 1], ['Bombaj', 19.076, 72.878, 2], ['Peking', 39.904, 116.407, 1], ['Šanghaj', 31.23, 121.474, 2],
    ['Tokio', 35.677, 139.65, 1], ['Soul', 37.567, 126.978, 3], ['Bangkok', 13.756, 100.502, 2], ['Singapur', 1.352, 103.82, 2],
    ['Jakarta', -6.208, 106.846, 1], ['Manila', 14.6, 120.984, 2], ['Dubaj', 25.205, 55.271, 2], ['Teherán', 35.689, 51.389, 2],
    ['Jeruzalém', 31.768, 35.214, 4], ['Káthmándú', 27.717, 85.324, 3], ['Novosibirsk', 55.03, 82.92, 2], ['Vladivostok', 43.116, 131.89, 2],
    ['Sydney', -33.869, 151.209, 1], ['Melbourne', -37.814, 144.963, 3], ['Perth', -31.953, 115.861, 1], ['Canberra', -35.281, 149.13, 3],
    ['Auckland', -36.848, 174.763, 1], ['New York', 40.713, -74.006, 1], ['Washington', 38.907, -77.037, 3], ['Chicago', 41.878, -87.63, 2],
    ['Los Angeles', 34.052, -118.244, 1], ['San Francisco', 37.775, -122.419, 3], ['Vancouver', 49.283, -123.121, 3], ['Ottawa', 45.421, -75.697, 3],
    ['Anchorage', 61.218, -149.9, 1], ['Honolulu', 21.307, -157.858, 1], ['Mexico', 19.433, -99.133, 1], ['Havana', 23.113, -82.366, 3],
    ['Bogotá', 4.711, -74.072, 3], ['Quito', -0.18, -78.467, 2], ['Lima', -12.046, -77.043, 1], ['Brasília', -15.794, -47.882, 3],
    ['Rio de Janeiro', -22.907, -43.173, 1], ['Buenos Aires', -34.604, -58.382, 1], ['Santiago de Chile', -33.449, -70.669, 3], ['Ushuaia', -54.802, -68.303, 3],
    ['Mnichov', 48.137, 11.575, 5], ['Norimberk', 49.454, 11.077, 5], ['Řezno', 49.02, 12.1, 5], ['Pasov', 48.574, 13.43, 5],
    ['Drážďany', 51.05, 13.737, 5], ['Lipsko', 51.34, 12.375, 5], ['Hamburk', 53.55, 9.993, 5], ['Hannover', 52.375, 9.732, 5],
    ['Kolín nad Rýnem', 50.938, 6.96, 5], ['Frankfurt nad Mohanem', 50.11, 8.682, 5], ['Stuttgart', 48.776, 9.183, 5], ['Linec', 48.306, 14.286, 5],
    ['Salcburk', 47.8, 13.045, 5], ['Innsbruck', 47.269, 11.404, 5], ['Štýrský Hradec', 47.071, 15.44, 5], ['Krakov', 50.062, 19.937, 5],
    ['Vratislav', 51.108, 17.038, 5], ['Katovice', 50.265, 19.024, 5], ['Poznaň', 52.406, 16.925, 5], ['Gdaňsk', 54.352, 18.646, 5],
    ['Lodž', 51.759, 19.456, 5], ['Žilina', 49.223, 18.739, 5], ['Košice', 48.716, 21.261, 5], ['Debrecín', 47.532, 21.627, 5],
    ['Segedín', 46.253, 20.141, 5], ['Lublaň', 46.056, 14.506, 5], ['Záhřeb', 45.815, 15.982, 5], ['Split', 43.518, 16.46, 5],
    ['Sarajevo', 43.856, 18.413, 5], ['Bělehrad', 44.787, 20.457, 5], ['Sofie', 42.698, 23.322, 5], ['Bukurešť', 44.427, 26.103, 5],
    ['Tirana', 41.328, 19.819, 5], ['Skopje', 41.998, 21.425, 5], ['Podgorica', 42.441, 19.263, 5], ['Priština', 42.663, 21.166, 5],
    ['Kišiněv', 47.01, 28.864, 5], ['Minsk', 53.904, 27.562, 5], ['Vilnius', 54.687, 25.28, 5], ['Riga', 56.95, 24.106, 5],
    ['Tallinn', 59.437, 24.754, 5], ['Lvov', 49.84, 24.03, 5], ['Oděsa', 46.47, 30.73, 5], ['Charkov', 49.993, 36.23, 5],
    ['Ženeva', 46.204, 6.143, 5], ['Curych', 47.377, 8.541, 5], ['Lucemburk', 49.611, 6.13, 5], ['Rotterdam', 51.92, 4.48, 5],
    ['Antverpy', 51.22, 4.402, 5], ['Lyon', 45.764, 4.836, 5], ['Marseille', 43.3, 5.37, 5], ['Toulouse', 43.605, 1.444, 5],
    ['Bordeaux', 44.838, -0.579, 5], ['Nice', 43.71, 7.262, 5], ['Milán', 45.464, 9.19, 5], ['Turín', 45.07, 7.687, 5],
    ['Janov', 44.41, 8.93, 5], ['Benátky', 45.44, 12.32, 5], ['Boloňa', 44.494, 11.343, 5], ['Florencie', 43.77, 11.256, 5],
    ['Neapol', 40.852, 14.268, 5], ['Palermo', 38.116, 13.361, 5], ['Barcelona', 41.385, 2.173, 5], ['Valencie', 39.47, -0.376, 5],
    ['Sevilla', 37.389, -5.984, 5], ['Porto', 41.15, -8.61, 5], ['Manchester', 53.48, -2.243, 5], ['Birmingham', 52.486, -1.89, 5],
    ['Edinburgh', 55.953, -3.189, 5], ['Göteborg', 57.709, 11.975, 5], ['Bergen', 60.39, 5.33, 5], ['Soluň', 40.64, 22.944, 5],
    ['Alexandrie', 31.2, 29.919, 5], ['Casablanca', 33.573, -7.59, 5], ['Alžír', 36.754, 3.059, 5], ['Tunis', 36.806, 10.181, 5],
    ['Tripolis', 32.887, 13.19, 5], ['Chartúm', 15.5, 32.56, 5], ['Kinshasa', -4.325, 15.322, 3], ['Luanda', -8.839, 13.29, 5],
    ['Abidžan', 5.36, -4.01, 5], ['Akkra', 5.604, -0.187, 5], ['Dar es Salaam', -6.792, 39.208, 5], ['Antananarivo', -18.879, 47.508, 5],
    ['Damašek', 33.513, 36.292, 5], ['Bagdád', 33.315, 44.366, 5], ['Rijád', 24.713, 46.675, 5], ['Mekka', 21.389, 39.858, 5],
    ['Kábul', 34.555, 69.207, 5], ['Karáčí', 24.861, 67.01, 5], ['Láhaur', 31.55, 74.343, 5], ['Kalkata', 22.573, 88.364, 5],
    ['Bengalúru', 12.972, 77.595, 5], ['Madrás', 13.083, 80.27, 5], ['Dháka', 23.81, 90.412, 5], ['Rangún', 16.84, 96.173, 5],
    ['Hanoj', 21.028, 105.834, 5], ['Ho Či Minovo Město', 10.823, 106.63, 5], ['Hongkong', 22.32, 114.17, 5], ['Kanton', 23.129, 113.264, 5],
    ['Čchung-čching', 29.563, 106.551, 5], ['Si-an', 34.341, 108.94, 5], ['Wu-chan', 30.593, 114.305, 5], ['Ósaka', 34.694, 135.502, 5],
    ['Kjóto', 35.012, 135.768, 5], ['Sapporo', 43.062, 141.354, 5], ['Pchjongjang', 39.039, 125.763, 5], ['Ulánbátar', 47.886, 106.906, 5],
    ['Taškent', 41.3, 69.24, 5], ['Astana', 51.169, 71.449, 5], ['Almaty', 43.238, 76.889, 5], ['Jekatěrinburg', 56.839, 60.606, 5],
    ['Omsk', 54.989, 73.368, 5], ['Irkutsk', 52.287, 104.281, 5], ['Brisbane', -27.47, 153.026, 5], ['Adelaide', -34.929, 138.601, 5],
    ['Wellington', -41.29, 174.777, 5], ['Montreal', 45.502, -73.567, 5], ['Toronto', 43.653, -79.383, 5], ['Boston', 42.36, -71.059, 5],
    ['Filadelfie', 39.953, -75.165, 5], ['Atlanta', 33.749, -84.388, 5], ['Miami', 25.775, -80.21, 5], ['Dallas', 32.777, -96.797, 5],
    ['Houston', 29.76, -95.37, 5], ['Denver', 39.739, -104.99, 5], ['Seattle', 47.606, -122.332, 5], ['Phoenix', 33.448, -112.074, 5],
    ['Guadalajara', 20.66, -103.35, 5], ['Panamá', 8.99, -79.52, 5], ['Caracas', 10.48, -66.904, 5], ['Medellín', 6.244, -75.581, 5],
    ['La Paz', -16.5, -68.15, 5], ['Asunción', -25.264, -57.576, 5], ['Montevideo', -34.9, -56.165, 5], ['São Paulo', -23.55, -46.633, 5],
    ['Recife', -8.05, -34.93, 5], ['Manaus', -3.119, -60.022, 5], ['Córdoba', -31.42, -64.189, 5],
    ['Tábor', 49.414, 14.658, 6], ['Písek', 49.309, 14.148, 6], ['Cheb', 50.08, 12.374, 6], ['Mladá Boleslav', 50.412, 14.906, 6],
    ['Kladno', 50.143, 14.103, 6], ['Most', 50.503, 13.636, 6], ['Děčín', 50.782, 14.215, 6], ['Chomutov', 50.461, 13.418, 6],
    ['Česká Lípa', 50.686, 14.538, 6], ['Trutnov', 50.561, 15.913, 6], ['Náchod', 50.416, 16.163, 6], ['Kolín', 50.028, 15.2, 6],
    ['Příbram', 49.69, 14.01, 6], ['Klatovy', 49.396, 13.295, 6], ['Český Krumlov', 48.813, 14.317, 6], ['Jindřichův Hradec', 49.144, 15.003, 6],
    ['Havlíčkův Brod', 49.608, 15.581, 6], ['Třebíč', 49.215, 15.882, 6], ['Znojmo', 48.856, 16.049, 6], ['Břeclav', 48.759, 16.882, 6],
    ['Uherské Hradiště', 49.07, 17.46, 6], ['Vsetín', 49.339, 17.996, 6], ['Prostějov', 49.472, 17.112, 6], ['Šumperk', 49.965, 16.971, 6],
    ['Opava', 49.938, 17.905, 6], ['Frýdek-Místek', 49.685, 18.35, 6],
  ],
  point: [
    ['Severní pól', 90, 0, 1], ['Jižní pól', -90, 0, 1], ['Greenwich', 51.478, 0, 4],
    ['Suezský průplav', 30.6, 32.33, 4], ['Panamský průplav', 9.1, -79.7, 4],
  ],
  trench: [['Mariánský příkop', 11.35, 142.2, 2]],
  cape: [['Mys Dobré naděje', -34.357, 18.474, 4], ['Mys Horn', -55.98, -67.27, 3]],
}

export const KIND = {
  continent: 'světadíl', ocean: 'oceán', sea: 'moře', river: 'řeka', lake: 'jezero', range: 'pohoří a vysočiny',
  plain: 'nížiny a plošiny', desert: 'poušť', peak: 'hora', city: 'město', point: 'zajímavé místo', country: 'stát nebo území',
  plateau: 'náhorní plošina', basin: 'pánev', island: 'ostrov', peninsula: 'poloostrov', cape: 'mys', strait: 'průliv',
  trench: 'hlubokomořský příkop', seafloor: 'dno oceánu', waterfall: 'vodopád',
}

// Kinds that may name one and the same thing, so a name is taken only once among them.
const FAMILY = { range: 'land', plain: 'land', desert: 'land', plateau: 'land', basin: 'land', ocean: 'sea', sea: 'sea', strait: 'sea', trench: 'floor', seafloor: 'floor' }
const key = (kind, name) => `${FAMILY[kind] ?? kind}:${name}`

/**
 * The places above plus those of the other files (`{kind: [[name, lat, lon, rank, extra?]]}`). A name the list
 * already has is left out. `added` marks places from the other files; `dropped` lists what was left out.
 */
export function merge(base, files, capitalNames = [], capitalNotes = {}) {
  const capital = new Set(capitalNames)
  const list = Object.entries(base).flatMap(([kind, rows]) => rows.map(([name, lat, lon, rank, extra]) => ({
    name, lat, lon, rank, kind, dup: extra === 'dup', height: typeof extra === 'number' ? extra : 0,
    note: typeof extra === 'string' && extra !== 'dup' ? extra : '', ...(kind === 'city' && capital.has(name) && { capital: true, note: capitalNotes[name] ?? '' }),
  })))
  const taken = new Set(list.map((p) => key(p.kind, p.name)))
  const dropped = []
  for (const file of files)
    for (const [kind, rows] of Object.entries(file))
      for (const [name, lat, lon, rank, extra = {}] of rows) {
        if (taken.has(key(kind, name))) { dropped.push(`${kind}:${name}`); continue }
        taken.add(key(kind, name))
        list.push({ ...extra, name, lat, lon, rank, kind, added: true, dup: false, height: extra.height ?? 0, note: extra.note ?? '' })
      }
  return { list, dropped }
}

export const { list: places, dropped } = merge(raw, [settlements.default, land, water], settlements.capitals, settlements.capitalNotes)

// Capitals whose point falls outside their state on the coarse country shapes, or inside a neighbour.
const STATE_OF = {
  Nassau: 'Bahamy', Bridgetown: 'Barbados', Kodaň: 'Dánsko', Džibuti: 'Džibutsko', Suva: 'Fidži', Banjul: 'Gambie', Konakry: 'Guinea',
  Jeruzalém: 'Izrael', Praia: 'Kapverdy', Tarawa: 'Kiribati', Nikósie: 'Kypr', Monrovia: 'Libérie', Majuro: 'Marshallovy ostrovy',
  Lisabon: 'Portugalsko', Apia: 'Samoa', Kingstown: 'Svatý Vincenc a Grenadiny', Stockholm: 'Švédsko', Funafuti: 'Tuvalu', Vatikán: 'Vatikán',
}
/** The state a capital belongs to. */
export const stateOf = (p, data) => STATE_OF[p.name] ?? data.country(p.lat, p.lon)?.name
