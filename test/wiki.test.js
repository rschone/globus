import test from 'node:test'
import assert from 'node:assert/strict'
import wiki from '../src/wiki.json' with { type: 'json' }

test('ambiguous names lead to the right Czech Wikipedia article', () => {
  const expected = {
    'river:Orinoko': 'Orinoko', 'river:Nil': 'Nil', 'river:Colorado': 'Colorado (řeka)', 'river:Morava': 'Morava (řeka)',
    'country:Kongo': 'Konžská republika', 'country:Haiti': 'Haiti', 'country:Irsko': 'Irsko', 'country:Niger': 'Niger', 'river:Niger': 'Niger (řeka)',
    'city:Praha': 'Praha', 'city:Victoria': 'Victoria (Seychely)', 'city:Salvador': 'Salvador (Brazílie)', 'river:Bug': 'Západní Bug',
    'lake:Bajkal': 'Bajkal', 'city:Mexico': 'Ciudad de México', 'country:Mexiko': 'Mexiko',
  }
  for (const [k, title] of Object.entries(expected)) assert.equal(wiki[k], title, k)
})
