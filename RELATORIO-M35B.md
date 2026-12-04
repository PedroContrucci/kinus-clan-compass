# RELATORIO-M35B — linha "Hoje" recolhida, dentro do cartão da viagem

## Arquivos tocados
- src/components/hoje/HojeCard.tsx · src/pages/Inicio.tsx (só o encaixe) · src/test/m35-hoje.test.tsx
- Intocados: src/data/*, hotelZones, michelinData, types/trip, hoje.ts, tripStore.ts.

## Textos finais
- Linha: `Hoje · dia N de M · Próximo HH:MM <nome>` | `Agora HH:MM <nome>` | `Dia concluído`, seta ▾/▴.
- Linha única (truncate + nowrap), botão inteiro, min-h 44 px, aria-expanded.
- Aberta: dia 1 começa com "Partida para <cidade>"; depois a lista de antes + "Ver roteiro completo".
- Posição: TripLinha recebe `children`; o HojeCard vai logo abaixo da linha da viagem (borda superior).
- Estado: localStorage `kinu:hoje-aberto:<tripId>:<AAAA-MM-DD>`, try/catch; sem storage = recolhido.
- Relógio 60 s e visibilitychange inalterados; atualizam a linha recolhida.

## O que cada teste mediu (Lisboa 10–15/01/2027, relógio simulado)
- 1: 13/01 07:00 recolhido → "Hoje · dia 4 de 6 · Próximo 08:00 …", 0 itens; aberto → 6 itens.
- 2: 12:45 → "Agora 12:30". 3: 23:00 → "Dia concluído".
- 4/5/6/7+8/9: partida, volta, sem cartão, Feito/Desfazer, Mapa — abrindo a linha antes.
- c: toque abre 6 itens, toque recolhe, aria-expanded. e: aberto sobrevive à remontagem.
- relógio: linha recolhida vai de Próximo 09:30 a Agora 09:30 após 60 s.
- inicio.test.tsx passou sem edição.

## Gates
tsc limpo · vitest 105 arquivos, 1034 passed, 0 failed · build ok · eslint sem problemas.

## Commit
18d608b feat(hoje): linha do dia recolhida por padrão, dentro do cartão da viagem (M35b)

## Push (feat)
To https://github.com/PedroContrucci/kinus-clan-compass
   43752e0..18d608b  main -> main
