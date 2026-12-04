# RELATORIO-M33 — lote "Lisboa almoço" fechado

Commit de dados: 245e9e9 (9 arquivos: 7 do sync + gabarito + snapshot).

## Passo 1 — diferença do motor (Lisboa MODERADO), antes → agora
| dia | hora | antes → agora | cat. |
|---|---|---|---|
| 2 | 12:30 | Ponto Final (Cacilhas) → Darwin's Café | lunch |
| 2 | 15:20→15:00 | Elétrico 28 (mesmo item, horário antecipado; consequência) | experience |
| 4 | 12:55→12:35 | Zé da Mouraria → Submerso (Oceanário) | lunch |
| 5 | 12:30 | Casa do Alentejo → Zé da Mouraria | lunch |
| 6 | 12:30 | Time Out Market → Este Oeste (CCB) | lunch |
(dia = dayNumber do motor; ids day-1/3/4/5 = dias 2/4/5/6)
Totais: totalCost dia2 780→760, dia4 830→880, dia5 990→940, dia6 670→690.
Breakdown: idêntico. michelinCount 1→1. Nº de dias e itens: igual. Só almoços + horário decorrente.

## Passo 2 — .snap (única linha alterada)
- 11/01/2027, segunda … Pavilhão do Conhecimento
+ 11/01/2027, segunda … Pavilhão do Conhecimento; Senhor Peixe
Gabarito: só a chave "Lisboa" mudou (round-trip das demais byte a byte).

## Passo 3 — gates
- tsc -p tsconfig.app.json --noEmit: limpo
- vitest run: 103 arquivos, 1019 passed | 3 skipped | 1 todo, 0 failed
- npm run build: ok (só avisos de chunk)

## Push do commit de dados
To https://github.com/PedroContrucci/kinus-clan-compass
   8801853..245e9e9  main -> main
