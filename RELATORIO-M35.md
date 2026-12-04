# RELATORIO M35 — cartão "Hoje" no Início (F1+F2; F3 eventos fora)
Commit: 7a4c1d1 `feat(hoje): cartão do dia de hoje no Início, com próximo item, mapa e feito (M35)`

## Arquivos tocados
- src/lib/hoje.ts (novo): `diaDeHoje`:20, `destaqueDoDia`:46, `mapaUrl`:58 — puros, `agora` por parâmetro.
- src/lib/tripStore.ts:153 — 1 linha preserva `doneAt` em normalizeTripDays; `setItemDone`:366 (updateTrip → espelho leva junto).
- src/components/hoje/HojeCard.tsx (novo) — próprio, não importa Viagens/RoteiroDia; relógio 60 s + visibilitychange; `agora` injetável.
- src/pages/Inicio.tsx:18,191 — import + cartão dentro do `<li>` da viagem ACTIVE/ongoing.
- src/test/m35-hoje.test.tsx (novo, 9 testes).
- Intocados: src/data, hotelZones, michelinData, types/trip.ts, Viagens, RoteiroDia, drawer, motor, functions, PDF.

## Textos visíveis
Hoje em <cidade> · dia N de M
Hoje: partida para <cidade> · dia 1 de M
Agora
Próximo
Mapa
Feito
Desfazer
Marcar <nome> como feito
Desfazer <nome>
Dia concluído
Ver roteiro completo

## O que cada teste mediu (store → Início → texto; relógio simulado; Lisboa 10–15/01/2027)
1. 13/01 07:00: "Hoje em Lisboa · dia 4 de 6", 6 linhas, "Próximo" no item das 08:00.
2. 13/01 12:45: "Agora" no almoço das 12:30.
3. 13/01 23:00: "Dia concluído", sem etiqueta.
4. 10/01 08:00: título de partida, 1 linha (voo), sem Mapa.
5. 15/01 11:00: destaque no voo das 14:00 (logística entra).
6. 16/01, rascunho e concluída: sem cartão.
7+8. "Feito": `doneAt` lido de `listTrips` (sobrevive à releitura), linha riscada, destaque vai ao 09:30; "Desfazer" apaga doneAt, destaque volta ao 08:00.
9. Href do Mapa = URL do drawer (nome limpo + cidade); template do drawer conferido no arquivo; voo/check-in sem Mapa.
+ relógio: 09:29:30 "Próximo" → +60 s "Agora".
Testes existentes do Início passam sem edição.

## Gates
- tsc -p tsconfig.app.json --noEmit: limpo.
- vitest run: 105 arquivos, 1032 passed, 3 skipped, 1 todo, 0 failed.
- npm run build: ok.
- eslint nos arquivos tocados: só 10 erros `no-explicit-any` JÁ existentes em tripStore.ts (nenhum novo).

## Push
```
To https://github.com/PedroContrucci/kinus-clan-compass
   3997199..7a4c1d1  main -> main
```

## Não feito / não medido
- Sem evento e sem conquista (decisão 3). Nada de redeploy (sem function tocada).
- "Feito" ao regerar o roteiro: NÃO medido; esperado perder (days novos).
- "Feito" ao trocar o voo: NÃO medido; leitura de código indica que writeFlightsThrough (flightModel.ts:343) não mexe em days, então preserva. Trocar item (Viagens.tsx:848-864) cria objeto novo → perde doneAt.
- Layout em celular real e botão "Mapa" em nova aba: não medidos (jsdom); alvos de toque 44 px por classe.
- Espelho kinu-beta: só leitura de código (payload inteiro), sem rede.
- Dia depois de feito: o destaque ignora feitos; se todos feitos → "Dia concluído".
