import { STATES, tseNumber, type RawResult } from './tse'

export type Finalist = '13' | '22'
export interface RoundVotes {
  votes: Record<Finalist, number | null>
  valid: number | null
}
export interface CityVotes {
  uf: string
  code: string
  name: string
  first: RoundVotes
  second: RoundVotes
}
export interface VoteDataset {
  source: string
  archiveGenerated: string[]
  national: { first: RoundVotes; second: RoundVotes }
  cities: CityVotes[]
}
export type ChangeFilter = 'all' | 'gain' | 'loss' | 'same' | 'zero' | 'missing'
export const voteDelta = (city: Pick<CityVotes, 'first' | 'second'>, n: Finalist) => {
  const first = city.first.votes[n]
  const second = city.second.votes[n]
  return first == null || second == null ? null : second - first
}
export function matchesChange(city: CityVotes, n: Finalist, filter: ChangeFilter): boolean {
  const delta = voteDelta(city, n)
  if (filter === 'all') return true
  if (filter === 'missing') return delta == null
  if (delta == null) return false
  if (filter === 'same') return delta === 0
  if (filter === 'zero') return city.second.votes[n] === 0
  return filter === 'gain' ? delta > 0 : delta < 0
}
export const normalizeCity = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR')

export function aggregateStates(cities: CityVotes[]): CityVotes[] {
  const groups = new Map<string, CityVotes[]>()
  for (const city of cities) {
    const group = groups.get(city.uf) ?? []
    group.push(city)
    groups.set(city.uf, group)
  }
  return [...groups].map(([uf, members]) => {
    const sum = (values: (number | null)[]) =>
      values.some((n) => n == null) ? null : values.reduce<number>((s, n) => s + n!, 0)
    const round = (r: 'first' | 'second'): RoundVotes => ({
      votes: {
        '13': sum(members.map((c) => c[r].votes['13'])),
        '22': sum(members.map((c) => c[r].votes['22'])),
      },
      valid: sum(members.map((c) => c[r].valid)),
    })
    return {
      uf,
      code: '',
      name: STATES[uf]?.name ?? 'Exterior',
      first: round('first'),
      second: round('second'),
    }
  })
}
export function votePercent(round: RoundVotes, candidate: Finalist): number | null {
  const votes = round.votes[candidate]
  return votes == null || round.valid == null || round.valid <= 0
    ? null
    : (100 * votes) / round.valid
}
export function voteDeltaPp(city: Pick<CityVotes, 'first' | 'second'>, candidate: Finalist) {
  const a = votePercent(city.first, candidate),
    b = votePercent(city.second, candidate)
  return a == null || b == null ? null : b - a
}

/** Validate the exact geography and round before using a live count in the comparison. */
export function readRoundVotes(raw: RawResult, turn: '1' | '2', city: CityVotes): RoundVotes {
  if (
    raw.f !== 'o' ||
    raw.t !== turn ||
    raw.ele !== (turn === '1' ? '6257' : '6258') ||
    !(city.code
      ? ['mu', 'mun'].includes(raw.tpabr) && raw.cdabr === city.code
      : raw.tpabr === 'uf' && raw.cdabr === city.uf) ||
    !raw.s ||
    !raw.v ||
    !['n', 'p', 'f'].includes(raw.and)
  )
    throw new Error('O arquivo do TSE não corresponde a este município e turno.')
  const office = raw.carg?.find((c) => c.cd === '1')
  if (!office) throw new Error('Resultado presidencial ausente no arquivo.')
  const candidates = office.agr.flatMap((a) => a.par.flatMap((p) => p.cand))
  const disclosed = raw.dv !== 'n' && (raw.and !== 'n' || (tseNumber(raw.s.st) ?? 0) > 0)
  return {
    votes: Object.fromEntries(
      (['13', '22'] as const).map((n) => [
        n,
        disclosed ? tseNumber(candidates.find((c) => c.n === n)?.vap) : null,
      ]),
    ) as RoundVotes['votes'],
    valid: disclosed ? tseNumber(raw.v.vv) : null,
  }
}
