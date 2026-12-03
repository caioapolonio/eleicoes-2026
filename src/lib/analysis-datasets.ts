import {
  summary,
  regions,
  states,
  bands,
  correlations,
  models,
  type Summary,
  type RegionRow,
  type StateRow,
  type BandRow,
  type CorrelationRow,
  type ModelRow,
} from './data'
import secondSummary from '../../data/analysis/segundo/resumo.json'
import secondRegions from '../../data/analysis/segundo/regioes.json'
import secondStates from '../../data/analysis/segundo/ufs.json'
import secondBands from '../../data/analysis/segundo/faixas.json'
import secondCorrelations from '../../data/analysis/segundo/correlacoes.json'
import secondModels from '../../data/analysis/segundo/modelos.json'

export interface AnalysisData {
  summary: Summary
  regions: RegionRow[]
  states: StateRow[]
  bands: BandRow[]
  correlations: CorrelationRow[]
  models: ModelRow[]
}
export const firstAnalysis: AnalysisData = { summary, regions, states, bands, correlations, models }
export const secondAnalysis: AnalysisData = {
  summary: secondSummary[0],
  regions: secondRegions,
  states: secondStates,
  bands: secondBands as BandRow[],
  correlations: secondCorrelations as CorrelationRow[],
  models: secondModels,
}
