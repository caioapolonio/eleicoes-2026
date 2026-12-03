import { resultUrl } from '../lib/tse'
import {
  matchesChange,
  aggregateStates,
  votePercent,
  voteDeltaPp,
  normalizeCity,
  voteDelta,
  type ChangeFilter,
  type CityVotes,
  type Finalist,
  type VoteDataset,
} from '../lib/vote-comparison'

const names = { '13': 'Lula', '22': 'Flávio Bolsonaro' }
const numbers: Finalist[] = ['13', '22']
const nf = new Intl.NumberFormat('pt-BR')
const count = (n: number | null) => (n == null ? '—' : nf.format(n))
const deltaText = (n: number | null) =>
  n == null ? '—' : n === 0 ? '0' : `${n > 0 ? '+' : '−'}${count(Math.abs(n))}`
const label = (city: CityVotes) => `${city.name} · ${city.uf.toUpperCase()}`
const key = (city: CityVotes) => `${city.uf}:${city.code}`
const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = '') => {
  const el = document.createElement(tag)
  el.textContent = text
  el.className = className
  return el
}
function deltaNode(n: number | null, withWords = false) {
  const p = make(
    'span',
    withWords && n === 0
      ? '0 votos de diferença · mesmo total'
      : `${deltaText(n)}${withWords && n != null ? ' votos de diferença' : ''}`,
    'vote-delta',
  )
  p.dataset.direction = n == null ? 'missing' : n === 0 ? 'same' : n > 0 ? 'gain' : 'loss'
  return p
}
function person(n: Finalist) {
  const article = make('article', '', 'vote-person')
  article.dataset.candidate = n
  article.append(make('h3', names[n]))
  return article
}
const sourceUrl = (city: CityVotes, turn: '1' | '2') =>
  resultUrl(
    {
      election: turn === '1' ? '6257' : '6258',
      cycle: 'ele2026',
      office: '1',
      uf: 'br',
    },
    city.uf,
    city.code,
  )

export async function startVoteComparison() {
  if (!document.getElementById('vote-comparison')) return
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
  const search = $<HTMLInputElement>('vote-search')
  const uf = $<HTMLSelectElement>('vote-uf')
  const candidate = $<HTMLSelectElement>('vote-candidate')
  const change = $<HTMLSelectElement>('vote-change')
  const order = $<HTMLSelectElement>('vote-order')
  const level = $<HTMLSelectElement>('vote-level')
  let data: VoteDataset
  let selected: CityVotes | undefined
  let page = 0
  let filtered: CityVotes[] = []
  const pageSize = 40
  try {
    const response = await fetch('/admin/data/votes.json', { cache: 'no-cache' })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    data = await response.json()
    if (!Array.isArray(data.cities) || !data.cities.length || !data.national?.second)
      throw new Error('Arquivo incompleto')
  } catch {
    $('vote-source-date').textContent =
      'Não foi possível carregar a comparação. Recarregue a página para tentar novamente.'
    return
  }
  $('vote-source-date').textContent =
    `Base consolidada do TSE: ${data.archiveGenerated.join(', ')} (Brasília). ${count(data.cities.filter((c) => c.uf !== 'zz').length)} municípios e ${count(data.cities.filter((c) => c.uf === 'zz').length)} localidades do exterior.`
  $<HTMLAnchorElement>('vote-archive-source').href = data.source
  const stateRows = aggregateStates(data.cities)
  const percent = (n: number | null) =>
    n == null
      ? '—'
      : `${n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
  const deltaPp = (city: CityVotes, candidate: Finalist) => {
    const value = voteDeltaPp(city, candidate)
    if (value == null) return '—'
    const rounded = Math.round(value * 100) / 100 + 0
    return `${rounded > 0 ? '+' : rounded < 0 ? '−' : ''}${Math.abs(rounded).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} p.p.`
  }
  $<HTMLButtonElement>('vote-download').disabled = false
  for (const n of numbers) {
    const article = person(n)
    const totals = make('div', '', 'vote-totals')
    const first = make('div')
    first.append(
      make('span', '1º turno', 'note'),
      make('br'),
      make('strong', count(data.national.first.votes[n])),
    )
    const second = make('div')
    second.append(
      make('span', '2º turno', 'note'),
      make('br'),
      make('strong', count(data.national.second.votes[n])),
    )
    totals.append(first, make('span', '→', 'note'), second)
    article.append(totals, make('p'))
    article.lastElementChild!.append(deltaNode(voteDelta(data.national, n), true))
    $('vote-national').append(article)
  }

  function renderDetail() {
    if (!selected) return
    $('vote-city-title').textContent = label(selected)
    const scale = Math.max(
      1,
      ...numbers.flatMap((n) => [selected!.first.votes[n] ?? 0, selected!.second.votes[n] ?? 0]),
    )
    $('vote-city-detail').replaceChildren(
      ...numbers.map((n) => {
        const article = person(n)
        for (const [title, round] of [
          ['1º turno', selected!.first],
          ['2º turno', selected!.second],
        ] as const) {
          const row = make('div', '', 'vote-bar-row')
          const track = make('div', '', 'vote-bar-track')
          const fill = make('div', '', 'vote-bar-fill')
          fill.style.width = `${(100 * (round.votes[n] ?? 0)) / scale}%`
          track.setAttribute('aria-hidden', 'true')
          track.append(fill)
          row.append(make('span', title), track, make('strong', count(round.votes[n])))
          article.append(row)
        }
        article.append(
          deltaNode(voteDelta(selected!, n), true),
          make(
            'p',
            `${percent(votePercent(selected!.first, n))} → ${percent(votePercent(selected!.second, n))} · ${deltaPp(selected!, n)}`,
            'note',
          ),
        )
        return article
      }),
    )
    $('vote-city-sources').replaceChildren(
      ...(['1', '2'] as const).map((turn) => {
        const a = make('a', `Arquivo oficial do ${turn}º turno`)
        a.href = sourceUrl(selected!, turn)
        a.target = '_blank'
        a.rel = 'noopener noreferrer'
        return a
      }),
    )
  }

  function render() {
    const n = candidate.value as Finalist
    const q = normalizeCity(search.value.trim())
    const scope = (level.value === 'state' ? stateRows : data.cities).filter(
      (city) =>
        (uf.value === 'all' || (uf.value === 'br' ? city.uf !== 'zz' : city.uf === uf.value)) &&
        normalizeCity(label(city)).includes(q),
    )
    filtered = scope.filter((city) => matchesChange(city, n, change.value as ChangeFilter))
    filtered.sort((a, b) => {
      if (order.value !== 'name') {
        const x = voteDelta(a, n),
          y = voteDelta(b, n)
        if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1
        if (x !== y) return order.value === 'desc' ? y - x : x - y
      }
      return a.name.localeCompare(b.name, 'pt-BR') || a.uf.localeCompare(b.uf)
    })
    const pages = Math.max(1, Math.ceil(filtered.length / pageSize))
    page = Math.min(page, pages - 1)
    const rows = filtered.slice(page * pageSize, (page + 1) * pageSize)
    $('vote-table')
      .querySelector('tbody')!
      .replaceChildren(
        ...rows.map((city) => {
          const tr = make('tr')
          tr.dataset.city = key(city)
          tr.setAttribute('aria-selected', String(selected === city))
          const th = make('th')
          th.scope = 'row'
          const button = make('button', label(city))
          button.type = 'button'
          button.addEventListener('click', () => {
            select(city)
            $('vote-city-title').scrollIntoView({
              behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
                ? 'instant'
                : 'smooth',
              block: 'center',
            })
          })
          th.append(button)
          tr.append(th)
          for (const number of numbers) {
            const delta = make('td')
            delta.append(
              deltaNode(voteDelta(city, number)),
              make('span', deltaPp(city, number), 'vote-cell-percent note'),
            )
            const first = make('td', count(city.first.votes[number]))
            const second = make('td', count(city.second.votes[number]))
            first.append(
              make('span', percent(votePercent(city.first, number)), 'vote-cell-percent note'),
            )
            second.append(
              make('span', percent(votePercent(city.second, number)), 'vote-cell-percent note'),
            )
            tr.append(first, second, delta)
          }
          return tr
        }),
      )
    $('vote-empty').hidden = filtered.length !== 0
    $('vote-count').textContent =
      `${count(filtered.length)} de ${count(scope.length)} localidades · diferença em votos e em pontos percentuais (p.p.)`
    $('vote-page').textContent = `Página ${page + 1} de ${pages}`
    $<HTMLButtonElement>('vote-prev').disabled = page === 0
    $<HTMLButtonElement>('vote-next').disabled = page >= pages - 1
    const focusFilter = $('vote-summary').contains(document.activeElement)
      ? (document.activeElement as HTMLElement).dataset.filter
      : undefined
    $('vote-summary').replaceChildren(
      ...(
        [
          ['gain', 'ganhou votos'],
          ['loss', 'perdeu votos'],
          ['same', 'ganhou 0 votos'],
        ] as const
      ).map(([filter, text]) => {
        const button = make(
          'button',
          `${names[n]} ${text} em ${count(scope.filter((c) => matchesChange(c, n, filter)).length)} locais`,
        )
        button.type = 'button'
        button.dataset.filter = filter
        button.setAttribute('aria-pressed', String(change.value === filter))
        button.addEventListener('click', () => {
          change.value = change.value === filter ? 'all' : filter
          page = 0
          render()
        })
        return button
      }),
    )
    if (focusFilter)
      $('vote-summary').querySelector<HTMLButtonElement>(`[data-filter="${focusFilter}"]`)?.focus()
  }

  function select(city: CityVotes) {
    selected = city
    renderDetail()
    render()
    $('vote-city-status').textContent =
      `Base consolidada do TSE, gerada em ${data.archiveGenerated.join(', ')} (Brasília). Consulta ao arquivo armazenado no site.`
  }
  for (const input of [search, uf, candidate, change, order])
    input.addEventListener(input === search ? 'input' : 'change', () => {
      page = 0
      render()
    })
  level.addEventListener('change', () => {
    page = 0
    search.value = ''
    change.value = 'all'
    select(
      level.value === 'state'
        ? stateRows.find((c) => c.uf === (selected?.uf ?? 'ce'))!
        : data.cities.find((c) => c.uf === (selected?.uf ?? 'ce'))!,
    )
  })
  $('vote-prev').addEventListener('click', () => {
    --page
    render()
  })
  $('vote-next').addEventListener('click', () => {
    ++page
    render()
  })
  $('vote-download').addEventListener('click', () => {
    const quote = (s: string) => `"${s.replace(/"/g, '""')}"`
    const safeName = (s: string) => quote(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s)
    const rows = [
      [
        'Municipio_ou_estado',
        'UF',
        'Codigo_TSE',
        'Lula_1T',
        'Lula_2T',
        'Lula_diferenca',
        'Flavio_1T',
        'Flavio_2T',
        'Flavio_diferenca',
      ].join(';'),
      ...filtered.map((city) =>
        [
          safeName(city.name),
          city.uf.toUpperCase(),
          quote(city.code),
          ...numbers.flatMap((n) => [
            city.first.votes[n] ?? '',
            city.second.votes[n] ?? '',
            voteDelta(city, n) ?? '',
          ]),
        ].join(';'),
      ),
    ]
    const url = URL.createObjectURL(
      new Blob(['\uFEFF' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8' }),
    )
    const a = make('a')
    a.href = url
    a.download = 'votos-1t-2t-2026.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1_000)
  })
  // Deterministic initial selection, independent of the candidates’ performance.
  select(data.cities[0])
}
