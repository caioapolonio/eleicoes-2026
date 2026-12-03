import { describe, expect, test } from 'bun:test'
import {
  matchesChange,
  readRoundVotes,
  voteDelta,
  aggregateStates,
  votePercent,
  voteDeltaPp,
  type CityVotes,
} from '../src/lib/vote-comparison'
import preparation from './fixtures/presidente-2t-preparacao.json' with { type: 'json' }
import dataset from '../data/admin/votes.json' with { type: 'json' }
import type { RawResult } from '../src/lib/tse'

const city: CityVotes = {
  uf: 'ce',
  code: '13080',
  name: 'ARNEIROZ',
  first: { votes: { '13': 100, '22': 50 }, valid: 160 },
  second: { votes: { '13': 120, '22': 50 }, valid: 170 },
}
describe('absolute vote changes', () => {
  test('counts the net vote difference, independently of valid-vote percentages', () => {
    expect(voteDelta(city, '13')).toBe(20)
    expect(voteDelta(city, '22')).toBe(0)
    expect(matchesChange(city, '22', 'same')).toBe(true)
    expect(matchesChange(city, '22', 'zero')).toBe(false)
    const loss = structuredClone(city)
    loss.second.votes['22'] = 0
    expect(voteDelta(loss, '22')).toBe(-50)
    expect(matchesChange(loss, '22', 'loss')).toBe(true)
    expect(matchesChange(loss, '22', 'zero')).toBe(true)
    expect(matchesChange(loss, '22', 'same')).toBe(false)
  })
  test('unknown counts never become zero votes or a loss', () => {
    const missing = structuredClone(city)
    missing.second.votes['22'] = null
    expect(voteDelta(missing, '22')).toBeNull()
    for (const filter of ['same', 'zero', 'gain', 'loss'] as const)
      expect(matchesChange(missing, '22', filter)).toBe(false)
    expect(matchesChange(missing, '22', 'missing')).toBe(true)
  })
  test('validates the exact official election, office and municipality in a live response', () => {
    const raw = structuredClone(preparation) as RawResult
    raw.tpabr = 'mu'
    raw.cdabr = city.code
    expect(readRoundVotes(raw, '2', city).votes['22']).toBeNull()
    raw.and = 'f'
    raw.tf = 's'
    expect(readRoundVotes(raw, '2', city).votes['22']).toBe(0)
    raw.dv = 'n'
    expect(readRoundVotes(raw, '2', city).votes['22']).toBeNull()
    expect(() => readRoundVotes(raw, '1', city)).toThrow()
    raw.cdabr = '99999'
    expect(() => readRoundVotes(raw, '2', city)).toThrow()
    raw.cdabr = city.code
    raw.tpabr = 'zona'
    expect(() => readRoundVotes(raw, '2', city)).toThrow()
    raw.tpabr = 'mu'
    raw.f = 's'
    expect(() => readRoundVotes(raw, '2', city)).toThrow()
  })
})

describe('consolidated TSE archive integrity', () => {
  test('state totals preserve national counts and missing values, with vote-share changes based on all valid votes', () => {
    const states = aggregateStates(dataset.cities)
    expect(states).toHaveLength(28)
    for (const round of ['first', 'second'] as const)
      for (const n of ['13', '22'] as const)
        expect(states.reduce((s, c) => s + c[round].votes[n]!, 0)).toBe(
          dataset.national[round].votes[n],
        )
    expect(votePercent(city.first, '13')).toBe(62.5)
    expect(voteDeltaPp(city, '13')).toBeCloseTo((100 * 120) / 170 - 62.5)
    const missing = structuredClone(city)
    missing.second.votes['13'] = null
    expect(aggregateStates([missing, city])[0].second.votes['13']).toBeNull()
  })
  test('all municipal and overseas vote counts sum to both national EA20 totals', () => {
    expect(new Set(dataset.cities.map((c) => `${c.uf}:${c.code}`)).size).toBe(dataset.cities.length)
    for (const round of ['first', 'second'] as const) {
      for (const n of ['13', '22'] as const) {
        const sum = dataset.cities.reduce((s, c) => s + (c[round].votes[n] ?? 0), 0)
        expect(sum).toBe(dataset.national[round].votes[n])
      }
      expect(dataset.cities.reduce((s, c) => s + (c[round].valid ?? 0), 0)).toBe(
        dataset.national[round].valid,
      )
    }
    expect(dataset.national.first.votes['22']).toBe(56_104_503)
    expect(dataset.national.second.votes['22']).toBe(59_826_041)
    expect(dataset.national.first.votes['13']).toBe(53_879_538)
    expect(dataset.national.second.votes['13']).toBe(64_256_232)
  })
  test('the exact-zero example has votes in both rounds, rather than a missing result', () => {
    const arneiroz = dataset.cities.find((c) => c.uf === 'ce' && c.name === 'ARNEIROZ')!
    expect(arneiroz.first.votes['22']).toBe(1157)
    expect(arneiroz.second.votes['22']).toBe(1157)
    expect(voteDelta(arneiroz, '22')).toBe(0)
    expect(matchesChange(arneiroz, '22', 'zero')).toBe(false)
  })
})
