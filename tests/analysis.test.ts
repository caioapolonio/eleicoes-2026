import { expect, test } from 'bun:test'
import { firstAnalysis, secondAnalysis } from '../src/lib/analysis-datasets'
import secondMunicipalities from '../public/data/municipios-2t.json' with { type: 'json' }
import votes from '../data/admin/votes.json' with { type: 'json' }

test('second-round public analysis uses second-round votes and excludes overseas from census comparisons', () => {
  const domestic = votes.cities.filter((c) => c.uf !== 'zz')
  expect(secondAnalysis.summary.valid_votes).toBe(domestic.reduce((s, c) => s + c.second.valid!, 0))
  expect(secondAnalysis.summary.valid_votes).not.toBe(firstAnalysis.summary.valid_votes)
  expect(secondMunicipalities).toHaveLength(domestic.length)
  expect(secondAnalysis.states.reduce((s, r) => s + r.valid_votes, 0)).toBe(
    secondAnalysis.summary.valid_votes,
  )
  expect(secondAnalysis.regions.reduce((s, r) => s + r.valid_votes, 0)).toBe(
    secondAnalysis.summary.valid_votes,
  )
  const arneiroz = secondMunicipalities.find(
    (c) => c.uf === 'CE' && c.municipio.toUpperCase() === 'ARNEIROZ',
  )!
  expect(arneiroz.votos_validos).toBe(5339)
  expect(arneiroz.pct_lula).toBe(Math.round((10000 * 4182) / 5339) / 100)
  expect(arneiroz.renda).toBeGreaterThan(0)
  for (const row of secondAnalysis.models) {
    expect(row.r2_lula).toBeGreaterThanOrEqual(0)
    expect(row.r2_lula).toBeLessThanOrEqual(1)
  }
})
