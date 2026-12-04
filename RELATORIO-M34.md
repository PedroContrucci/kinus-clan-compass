# RELATORIO-M34 — teto honesto (voo encontrado e não aplicado)

Commit feat: 6bb39ec — feat(voo): faixa do voo encontrado mostra o preço e o efeito no teto (M34)

## Arquivos tocados
- src/lib/flightRanking.ts:196-255 — novos `pendingFlightPair` (o par que "aplicar" aplica), `pendingFlightQuote` (preço/pagantes/total), `pendingFlightLine` (texto da faixa)
- src/lib/cockpitLines.ts:10,33-42 — `analysisSummary` com os dois números (só pendente + budgetSource 'user')
- src/components/cockpit/DraftCockpit.tsx:157-158 (subtítulo do chip), :302 (applyPendingPick usa o mesmo par), :319 e :453 (faixa)
- src/test/m34-teto-honesto.test.tsx (novo, 4 testes)

## Textos finais ao usuário
- KINU encontrou: com escala · chega 07:55 (+1) · ida + volta R$ 6.836/pessoa · R$ 27.344 para 4 pagantes · preço de referência · aplicar
- … ida + volta R$ X/pessoa (volta estimada) · … (ou "(ida estimada)")
- Análise: R$ 4.118 acima do teto com o voo estimado · R$ 11.682 acima com o voo encontrado
- Variantes de cada metade: "dentro do teto com o voo estimado" / "dentro do teto com o voo encontrado"
- "menor preço" sai da faixa quando o par não é o mais barato da lista (as demais ressalvas ficam)

## Como o R3 é garantido
Faixa e botão leem o MESMO par (`pendingFlightPair`); o total usa `getSelectedFlightPlannedTotal`, a mesma conta do write-through.

## O que cada teste mediu (m34-teto-honesto.test.tsx, Lisboa 2 adultos + 2 crianças 8 e 12, teto R$ 25.000)
1. faixa exata com R$ 6.836/pessoa, R$ 27.344, 4 pagantes, sem "menor preço" (UX 2.696 < LATAM 2.873)
2. linha de análise com os dois números (total − voo planejado + 27.344, vs teto), na tela
3. clicar "aplicar" → finances.categories.flights.planned = 27.344 (= faixa); análise volta a um número
4. sem teto informado: faixa com preço, análise sem "com o voo"
5. viagem do motor: sem faixa, análise inalterada
6. só a ida cotada: "(volta estimada)" e total = (3.963 + estimativa da volta) × 4

Testes existentes que travavam os textos: nenhum precisou de ajuste (cockpitCard, budgetTruth, m31c passaram sem edição).

## Gates
- tsc -p tsconfig.app.json --noEmit: limpo
- vitest run: 104 arquivos, 1023 passed, 3 skipped, 1 todo, 0 failed
- npm run build: ok
- eslint nos arquivos tocados: só 2 erros `no-explicit-any` + 1 warning já existentes em DraftCockpit.tsx:59,61,91; nada novo

## Não feito / não medido
- Não medi em produção nem com a API real; números do teste são os de Lisboa, mas o plano do fixture difere do de prod (1.008 acima, não 4.118).
- A faixa só aparece quando a IDA tem cotação (condição `pendingPick` pré-existente); volta cotada sem ida cotada não mostra faixa. Não alterei (regra de exibição/aplicação).
- Sem mudança em finances, buckets, flights.planned, replan, motor, composeTrip, tripFacts, PDF, functions, data/, types/trip.ts.
