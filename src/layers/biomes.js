import { borders, colorRow, named, pathOf, town, water } from '../paint.js'

export const BIOMES = {
  rainforest: ['#1f7a4d', 'tropické deštné a vlhké lesy'], monsoon: ['#6fae4e', 'suché tropické lesy'], savanna: ['#d9c35a', 'savana'], wetland: ['#4fb3bf', 'mokřady'],
  desert: ['#efcf9b', 'pouště a suché křoviny'], mediterranean: ['#c98a54', 'středomořská krajina'], steppe: ['#e6e08a', 'step a prérie'],
  temperate: ['#9ccb86', 'lesy mírného pásu'], taiga: ['#4f8f8b', 'tajga'], tundra: ['#b9c3cf', 'tundra'],
  alpine: ['#a58fb5', 'horské stepi a louky'], ice: ['#f4f8fb', 'led a holé skály'],
}
const SEA = '#cfe3ef'
const EMPTY = '#dcdcd8'
let areas

export default {
  id: 'biomes', name: 'Přírodní krajiny', group: 'nature', swatch: 'conic-gradient(#1f7a4d 25%,#efcf9b 0 50%,#4f8f8b 0 75%,#d9c35a 0)',
  async load() {
    if (areas) return
    const r = await fetch(`${import.meta.env.BASE_URL}data/atlas/biomes.json`)
    if (!r.ok) throw new Error(`biomes.json: ${r.status}`)
    areas = (await r.json()).map((a) => ({ id: a.id, list: [a] }))
  },
  draw(ctx, W, H, data) {
    ctx.fillStyle = SEA
    ctx.fillRect(0, 0, W, H)
    ctx.save()
    ctx.clip(pathOf(data.countries, W, H), 'evenodd')
    // Islands too small for the source stay neutral.
    ctx.fillStyle = EMPTY
    ctx.fillRect(0, 0, W, H)
    ctx.lineJoin = 'round'
    // The outline first: it fills the slivers between the coast of the source and the sharper one used here.
    for (const pass of ['stroke', 'fill'])
      for (const { id, list } of areas) {
        ctx.fillStyle = ctx.strokeStyle = BIOMES[id][0]
        ctx.lineWidth = ((pass === 'stroke' ? 14 : 1) * W) / 8192
        const path = pathOf(list, W, H)
        ctx.stroke(path)
        if (pass === 'fill') ctx.fill(path, 'evenodd')
      }
    ctx.restore()
    water(ctx, W, H, data, '#6fa9cc', { maxRank: 2, scale: 0.6 })
    borders(ctx, W, H, data, '#14263d59', 1.5)
  },
  names: ['cities', 'relief', 'seas'],
  labels: () => named({ city: town }),
  text: 'Jaká příroda by tu rostla sama od sebe, bez zásahu lidí. Dnes je na mnoha místech pole nebo město: i v Česku by jinak byly skoro všude lesy.',
  legend: () => {
    const rows = [...Object.values(BIOMES), [EMPTY, 'bez údajů']]
    return `<div class="legend-cols wrap">${colorRow(rows.slice(0, 7))}${colorRow(rows.slice(7))}</div>`
  },
}
