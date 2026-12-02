# RELATORIO-M31A — fatos da viagem (função pura + testes)

## O que entrou
- `src/lib/tripFacts.ts`: `tripFacts(trip)` e `tripFactsText(facts)`. Sem mudança de comportamento, tela ou borda.
- `src/test/tripFacts.test.ts` + snapshot `src/test/__snapshots__/tripFacts.test.ts.snap` (caminho real: planFromAgent → buildDraftTrip → tripFacts, routeLookup nulo).
- Valores medidos = esperados; nenhum teste ajustado.
- Gates: tsc limpo · vitest 998 passed (base 994 + 4), 0 failed · build ok · eslint sem saída.

## De onde vem cada regra
- Dia da semana `weekdayOf` (itineraryValidator.ts:840); aviso `dayAlert` (seasonal.ts:131); fechados `opensOn` (itineraryValidator.ts:834) ∪ `unavailableIdsOnDate` (seasonal.ts:101).
- Chegada: pouso + 60 + `AIRPORT_HOP_MIN` (itineraryEngine.ts:419,1226), meia hora p/ cima. Volta: 8h + `lastDayWindowHours` (itineraryValidator.ts:464), como `outsideDayWindow` (importItinerary.ts:111).
- Multiplicadores: `paxOf` (pax.ts:20) + `convertToItineraryActivity` (itineraryEngine.ts:273-300).
- Saldo: budget − `finances.categories.flights.planned` − `accommodation.totalPrice` − `cost` do `slot-transfer` (Rio 3.200/3.100/154; Lisboa 16.800/3.100/198).

## Campos null: nenhum nas duas cenas. Ficam null se a fonte faltar: `estimado` sem voo selecionado, `saldo` com componente não numérico, `voltaUltimoItemAte` sem hora de volta, `transferVolta` sem item de transfer.

## Exports acrescentados: nenhum.

## tripFactsText — Cena A (Rio)
```
FATOS DA VIAGEM
Destino Rio de Janeiro (origem São Paulo) · 2 adultos + 2 crianças · perfil Conforto
Voo de ida: sai 18/01 às 08:00, chega 18/01 às 09:00 (estimado)
Voo de volta: sai 22/01 às 14:00 (estimado)
Hotel: Arena Copacabana Hotel, Copacabana · check-in 18/01 14:00 · check-out 22/01 10:45 · 4 noites
Dia da chegada: primeiro item a partir de 11:00
Dia da volta: último item termina até 12:00
Dias:
- 18/01, segunda, chegada — não abrem: Aconchego Carioca; Aprazível; Bar dos Descasados; Bar do David; BioParque do Rio; Café do Alto; Carioca da Gema; Feira Hippie de Ipanema (domingo); Feira do Rio Antigo (Rua do Lavradio); Feira de São Cristóvão; Forte de Copacabana; Marchezinho; Planetário da Gávea; Rio Scenarium; The Slow Bakery
- 19/01, terça, cheio — não abrem: Bar dos Descasados; Bar do David; BioParque do Rio; Café do Alto; CCBB Rio; Feira Hippie de Ipanema (domingo); Feira do Rio Antigo (Rua do Lavradio); Rio Scenarium
- 20/01, quarta, cheio — 20/01 — feriado municipal de São Sebastião — comércio fechado, museus podem fechar — não abrem: Bar dos Descasados; Feira Hippie de Ipanema (domingo); Feira do Rio Antigo (Rua do Lavradio); Museu do Amanhã; MAR — Museu de Arte do Rio
- 21/01, quinta, cheio — não abrem: Feira Hippie de Ipanema (domingo); Feira do Rio Antigo (Rua do Lavradio)
- 22/01, sexta, volta — não abrem: Feira Hippie de Ipanema (domingo); Feira do Rio Antigo (Rua do Lavradio)
Dinheiro: teto R$ 12.000; voo R$ 3.200; hotel R$ 3.100; transfer R$ 154; sobram R$ 5.546 para alimentação e passeios
Preços do catálogo são por pessoa: refeição × 4; ingresso × 2
```
## tripFactsText — Cena B (Lisboa)
```
FATOS DA VIAGEM
Destino Lisboa (origem São Paulo) · 2 adultos + 2 crianças · perfil Conforto
Voo de ida: sai 10/01 às 21:00, chega 11/01 às 09:00 (estimado)
Voo de volta: sai 15/01 às 14:00 (estimado)
Hotel: My Story Hotel Rossio, Baixa · check-in 11/01 15:00 · check-out 15/01 09:45 · 4 noites
Dia da chegada: primeiro item a partir de 11:00
Dia da volta: último item termina até 11:00
Dias:
- 11/01, segunda, chegada — não abrem: Mosteiro dos Jerónimos; Pap'Açôrda; Cervejaria Ramiro; Torre de Belém; O Velho Eurico (Castelo); Feira da Ladra; Pavilhão do Conhecimento
- 12/01, terça, cheio — não abrem: Museu Calouste Gulbenkian; Ponto Final (Cacilhas); MAAT — Museu de Arte, Arquitetura e Tecnologia
- 13/01, quarta, cheio — não abrem: Feira da Ladra
- 14/01, quinta, cheio — não abrem: Feira da Ladra
- 15/01, sexta, volta — não abrem: Feira da Ladra
Dinheiro: teto R$ 25.000; voo R$ 16.800; hotel R$ 3.100; transfer R$ 198; sobram R$ 4.902 para alimentação e passeios
Preços do catálogo são por pessoa: refeição × 4; ingresso × 2
```
## git push (feat)
```
To https://github.com/PedroContrucci/kinus-clan-compass
   e53590f..7eea804  main -> main
```
