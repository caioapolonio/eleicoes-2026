# /// script
# requires-python = ">=3.13"
# dependencies = ["numpy"]
# ///
"""Cross final second-round municipal votes with the existing IBGE census indicators."""

import csv
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import analyze


def main():
    votes = json.loads((ROOT / 'data/admin/votes.json').read_text())
    source = {(c['uf'].upper(), c['code']): c for c in votes['cities'] if c['uf'] != 'zz'}
    original = list(csv.DictReader((ROOT / 'data/municipios_presidente_1t_2026.csv').open()))
    analyzed = analyze.load_rows()
    if len(original) != len(analyzed):
        raise ValueError('IBGE row alignment mismatch')
    rows = []
    seen = set()
    for raw, row in zip(original, analyzed, strict=True):
        key = (raw['state'], raw['tse_code'].zfill(5))
        city = source.get(key)
        if city is None:
            raise ValueError(f'Second-round votes absent: {key}')
        seen.add(key)
        second = city['second']
        valid = second['valid']
        flavio, lula = second['votes']['22'], second['votes']['13']
        if valid is None or valid <= 0 or flavio is None or lula is None or flavio + lula != valid:
            raise ValueError(f'Incomplete second-round votes: {key}')
        row.update(valid_votes=valid, votes_flavio=flavio, votes_lula=lula,
                   pct_flavio=100 * flavio / valid, pct_lula=100 * lula / valid,
                   winner='FLAVIO BOLSONARO' if flavio > lula else 'LULA' if lula > flavio else 'EMPATE')
        rows.append(row)
    if seen != set(source):
        raise ValueError(f'Municipalities missing IBGE association: {set(source) - seen}')
    tables = {
        'resumo': analyze.summary(rows), 'regioes': analyze.by_group(rows, 'region', analyze.REGIONS),
        'ufs': analyze.by_state(rows), 'faixas': analyze.vote_bands(rows),
        'correlacoes': analyze.correlations(rows), 'modelos': analyze.models(rows),
        'municipios': analyze.municipalities(rows),
    }
    out = ROOT / 'data/analysis/segundo'
    out.mkdir(parents=True, exist_ok=True)
    for name, table in tables.items():
        (out / f'{name}.json').write_text(json.dumps(table, ensure_ascii=False))
    (ROOT / 'public/data/municipios-2t.json').write_text(json.dumps(tables['municipios'], ensure_ascii=False))
    print(f'{len(rows)} municípios do 2º turno associados aos indicadores do IBGE.')
    print(json.dumps(tables['resumo'], ensure_ascii=False))


if __name__ == '__main__':
    main()
