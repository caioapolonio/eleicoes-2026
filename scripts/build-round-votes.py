# /// script
# requires-python = ">=3.11"
# dependencies = ["certifi"]
# ///
"""Build municipal vote comparisons from the official archive, checking both national totals."""

import argparse
import collections
import csv
import io
import json
from pathlib import Path
import ssl
import urllib.request
import zipfile

import certifi

ROOT = Path(__file__).resolve().parents[1]
ARCHIVE_URL = 'https://cdn.tse.jus.br/estatistica/sead/odsele/votacao_partido_munzona/votacao_partido_munzona_2026.zip'
BASE = 'https://resultados.tse.jus.br/oficial/ele2026'
CONTEXT = ssl.create_default_context(cafile=certifi.where())


def download(url):
    with urllib.request.urlopen(url, context=CONTEXT, timeout=120) as response:
        return response.read()


def round_votes(votes, seen, turn):
    # An absent candidate/turn is missing data, never an inferred zero.
    return {
        'votes': {n: votes[(turn, n)] if (turn, n) in seen else None for n in ('13', '22')},
        'valid': sum(v for (t, _), v in votes.items() if t == turn) if any(t == turn for t, _ in seen) else None,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--archive', type=Path, help='Reuse an already downloaded official ZIP')
    args = parser.parse_args()
    data = args.archive.read_bytes() if args.archive else download(ARCHIVE_URL)
    cities = {}
    total = collections.Counter()
    total_seen = set()
    stamps = set()
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        member = 'votacao_partido_munzona_2026_BR.csv'
        with archive.open(member) as raw:
            for row in csv.DictReader(io.TextIOWrapper(raw, encoding='latin-1'), delimiter=';'):
                if row['CD_CARGO'] != '1' or row['NR_TURNO'] not in ('1', '2'):
                    continue
                if row['ANO_ELEICAO'] != '2026':
                    raise ValueError('Unexpected election year')
                turn, number = row['NR_TURNO'], row['NR_PARTIDO']
                votes = int(row['QT_VOTOS_NOMINAIS_VALIDOS'])
                if votes < 0:
                    raise ValueError('Negative official votes')
                uf, code = row['SG_UF'].lower(), row['CD_MUNICIPIO'].zfill(5)
                city = cities.setdefault(f'{uf}:{code}', {
                    'uf': uf, 'code': code, 'name': row['NM_MUNICIPIO'],
                    'counts': collections.Counter(), 'seen': set(),
                })
                city['counts'][(turn, number)] += votes
                city['seen'].add((turn, number))
                total[(turn, number)] += votes
                total_seen.add((turn, number))
                stamps.add(f"{row['DT_GERACAO']} {row['HH_GERACAO']}")
    if not cities or not all((t, n) in total_seen for t in ('1', '2') for n in ('13', '22')):
        raise ValueError('Archive does not include both presidential rounds')
    national = {}
    for turn, election in [('1', '6257'), ('2', '6258')]:
        url = f'{BASE}/{election}/dados/br/br-c0001-e00{election}-u.json'
        official = json.loads(download(url))
        if (official['ele'], official['t'], official['f'], official['tf']) != (election, turn, 'o', 's') or official.get('dv') == 'n':
            raise ValueError('National result is not final and disclosed')
        candidates = {
            c['n']: int(c['vap'])
            for office in official['carg'] if office['cd'] == '1'
            for a in office['agr'] for p in a['par'] for c in p['cand']
        }
        for number in ('13', '22'):
            if total[(turn, number)] != candidates[number]:
                raise ValueError(f'National mismatch: turn {turn}, candidate {number}')
        result = round_votes(total, total_seen, turn)
        if result['valid'] != int(official['v']['vv']):
            raise ValueError(f'Valid vote mismatch in round {turn}')
        national['first' if turn == '1' else 'second'] = result
        print(f'Turno {turn}: candidatos e votos válidos conferem com o EA20 nacional.')
    rows = [
        {k: c[k] for k in ('uf', 'code', 'name')} | {
            'first': round_votes(c['counts'], c['seen'], '1'),
            'second': round_votes(c['counts'], c['seen'], '2'),
        }
        for c in cities.values()
    ]
    rows.sort(key=lambda c: (c['uf'], c['name']))
    document = {
        'source': ARCHIVE_URL, 'archiveGenerated': sorted(stamps),
        'national': national, 'cities': rows,
    }
    path = ROOT / 'data' / 'admin' / 'votes.json'
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix('.tmp')
    temporary.write_text(json.dumps(document, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    temporary.replace(path)
    print(f'{len(rows)} localidades gravadas em {path}')


if __name__ == '__main__':
    main()
