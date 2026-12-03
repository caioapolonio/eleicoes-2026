import { max } from 'd3'
import { mount } from '../lib/chart-kit'
import { CANDIDATES, type BandVariable } from '../lib/data'
import type { AnalysisData } from '../lib/analysis-datasets'
import { fmt } from '../lib/format'
import { pairedBars } from '../charts/paired-bars'
import { stateMargins } from '../charts/state-margins'
import { bandLines } from '../charts/bands'

export function startAnalysis() {
  const { bands, models, regions, states } = JSON.parse(
    document.getElementById('analysis-data')!.textContent!,
  ) as AnalysisData

  const bandMax = Math.ceil((max(bands, (b) => Math.max(b.pct_flavio, b.pct_lula)) ?? 0) / 10) * 10
  const bandFormat: Record<BandVariable, (v: number) => string> = {
    renda: fmt.money,
    pretos_pardos: fmt.pct0,
    alfabetizacao: fmt.pct0,
  }
  const candidateLines = (row: { pct_flavio: number; pct_lula: number }) =>
    CANDIDATES.map((c) => ({
      color: c.color,
      text: `${c.short}: ${fmt.pct(row[`pct_${c.key}`])}`,
    }))

  const charts: Record<string, (box: HTMLElement, width: number) => void> = {
    regions: (box, width) =>
      pairedBars(box, width, regions, {
        label: (r) => r.region,
        value: (r, key) => r[`pct_${key}`],
        format: fmt.pct0,
        tip: (r) => ({
          head: r.region,
          rows: [
            ...candidateLines(r),
            {
              text: `Municípios vencidos: Flávio ${fmt.int(r.vitorias_flavio)}, Lula ${fmt.int(r.vitorias_lula)}`,
            },
            { text: `${fmt.int(r.valid_votes)} votos válidos` },
          ],
        }),
      }),
    states: (box, width) => stateMargins(box, width, states),
    models: (box, width) =>
      pairedBars(box, width, models, {
        label: (r) => r.modelo,
        value: (r, key) => r[`r2_${key}`],
        format: fmt.share,
        tip: (r) => ({
          head: r.modelo,
          rows: CANDIDATES.map((c) => ({
            color: c.color,
            text: `${c.short}: R² ${fmt.share(r[`r2_${c.key}`])}`,
          })),
        }),
      }),
  }
  for (const variable of Object.keys(bandFormat) as BandVariable[]) {
    charts[`band-${variable}`] = (box, width) =>
      bandLines(
        box,
        width,
        bands.filter((b) => b.variavel === variable),
        bandFormat[variable],
        bandMax,
      )
  }

  document.querySelectorAll<HTMLElement>('[data-chart]').forEach((box) => {
    box.classList.remove('loading')
    mount(box, charts[box.dataset.chart!])
  })
}
