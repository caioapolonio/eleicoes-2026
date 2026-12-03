# Eleições 2026: análise descritiva dos resultados

Resultados consolidados do TSE cruzados com indicadores municipais do Censo 2022 do IBGE. O site apresenta dados dos dois candidatos que disputaram o segundo turno, com o mesmo tratamento visual e estatístico. No primeiro turno, o denominador inclui os votos válidos de todos os candidatos.

**Site:** [eleicoes-2026.caioapolonio.dev](https://eleicoes-2026.caioapolonio.dev/)

## Páginas e escopo

- `/`: primeiro turno, com distribuição regional, margens estaduais, mapa municipal, faixas de renda/cor ou raça/alfabetização, correlações e regressões.
- `/segundo-turno/`: os mesmos gráficos, calculados com os votos próprios do segundo turno.
- `/admin/`: comparação dos totais entre turnos por município, estado e exterior, com filtros e CSV, protegida por login.
- `/admin/apuracao/` e `/comparar-turnos/`: endereços antigos encaminhados ao painel administrativo.

A eleição está encerrada. As páginas usam arquivos armazenados no próprio site e **não fazem requisições à API do TSE**, nem no carregamento, nem ao usar filtros, nem em segundo plano. Links para fontes oficiais são acessados somente por ação do visitante. Não há consultas agendadas ao TSE.

## Fontes e metodologia

A base consolidada do TSE, gerada em **03/12/2026 às 08:31:43 (Brasília)**, foi conferida nesta revisão. Os totais nacionais dos dois candidatos e de todos os votos válidos dos dois turnos coincidem com os EA20 nacionais. Todos os votos municipais do primeiro turno usados na análise também coincidem com esse arquivo consolidado. Os dados de 5.571 municípios e 186 localidades do exterior permaneceram iguais aos da base anterior.

- [TSE: votação nominal válida por partido, município e zona](https://cdn.tse.jus.br/estatistica/sead/odsele/votacao_partido_munzona/votacao_partido_munzona_2026.zip). Para presidente, o número do partido corresponde ao candidato; as zonas são somadas por município.
- [TSE: dados abertos de resultados de 2026](https://dadosabertos.tse.jus.br/dataset/resultados-2026).
- [IBGE: renda domiciliar per capita, tabela 10295](https://sidra.ibge.gov.br/tabela/10295).
- [IBGE: cor ou raça, tabela 9605](https://sidra.ibge.gov.br/tabela/9605).
- [IBGE: alfabetização, tabela 9543](https://sidra.ibge.gov.br/tabela/9543).

Os municípios são associados por código TSE/IBGE, não por nome. Os indicadores do Censo são os mesmos nos dois turnos; votos, percentuais, faixas, correlações e R² são recalculados para cada turno.

O exterior fica fora dos cruzamentos com o Censo e já está incluído no total nacional mostrado no admin. Boa Esperança do Norte não recebe indicadores censitários inventados: entra nos totais eleitorais e fica fora dos recortes sem informação. Empates não são atribuídos a nenhum candidato.

Faixas, correlações e regressões são ponderadas por votos válidos; renda usa escala logarítmica. O R² descreve o ajuste aos próprios dados e não mede causalidade nem desempenho de previsão para outras eleições. As associações são municipais e não permitem inferir votos individuais. As cores da margem usam escala simétrica; as cores do mapa têm limites de percentis, informados na tela, para distinguir melhor os valores centrais.

A revisão editorial removeu afirmações generalizantes sobre grupos de eleitores e narrativas de preferência política. As páginas descrevem métodos e resultados, sem recomendação eleitoral ou julgamento sobre candidatos. Totais iguais no admin são um filtro de dados, não um diagnóstico de irregularidade.

## Desenvolvimento e manutenção dos dados

```bash
bun install --frozen-lockfile
bun run admin:init
bun run dev --host 127.0.0.1 --port 4323
```

A atualização das bases é uma operação **manual de manutenção**, executada por quem administra o projeto. Ela não faz parte da navegação, do build ou do deploy:

```bash
bun run data
bun run data:second
```

`build_dataset.py` gera o CSV do primeiro turno e confere os totais; `analyze.py` gera as análises do primeiro turno. `scripts/build-round-votes.py` baixa o arquivo consolidado dos dois turnos, verifica as somas nacionais e salva `data/admin/votes.json`. `scripts/build-second-analysis.py` associa os indicadores do IBGE aos votos do segundo turno e recalcula as análises. A data da última conferência está em `data/analysis/provenance.json`.

## Admin e segredos

A senha forte é configurada no servidor, com sessão criptografada por `iron-session`. `bun run admin:init` cria um `.env` local com permissão 600 e não imprime os segredos. As chaves são:

- `ADMIN_PASSWORD`: pelo menos 16 caracteres; o gerador usa 32 caracteres aleatórios.
- `ADMIN_SESSION_SECRET`: segredo aleatório de pelo menos 32 caracteres.
- `ADMIN_ORIGIN`: origem exata autorizada. Local: `http://127.0.0.1:4323`; produção: `https://eleicoes-2026.caioapolonio.dev`.

A sessão dura oito horas, usa cookie `HttpOnly`, `SameSite=Strict` e `Secure` em HTTPS. Login/logout exigem origem autorizada; cinco falhas bloqueiam tentativas por 15 minutos, em memória por instância. Alterar senha/segredo invalida todas as sessões; logout apaga o cookie do navegador. As respostas administrativas usam `private, no-store` e `noindex`. Sem configuração válida, o admin retorna 503 e o público continua acessível. O `.env` não é versionado nem incluído na imagem Docker.

## Validação e publicação

```bash
bun run verify
PLAYWRIGHT_CHANNEL=chrome bun run test:e2e
```

O CI verifica formato, testes, tipos, build e sintaxe Python; depois testa a imagem Docker real em desktop e celular. Os testes verificam gráficos, login/logout, proteção do JSON e ausência de chamadas ao TSE inclusive após avançar o relógio além dos antigos intervalos de consulta.

A imagem usa Astro Node, usuário `node`, porta 80 e healthcheck público. As duas páginas públicas são pré-renderizadas. No Coolify, configure as três variáveis `ADMIN_*` apenas em runtime. O webhook da `main` publica pelo Dockerfile; a configuração remota fica fora do repositório.
