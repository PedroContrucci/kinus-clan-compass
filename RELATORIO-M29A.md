# RELATORIO M29a — rotas domésticas na tabela de duração de voo

**Commit de código:** `a00dc50` `data(voo): rotas domésticas de São Paulo para Rio, Salvador, Porto Seguro e Gramado`
**Origem:** M29 (desenho medido, STEP1 não commitado), pergunta 9: sem a rota, o fallback por fuso devolvia 4h (Porto Seguro: 11h, ida 23:00).

## O que mudou
- `src/types/trip.ts`: **+4 linhas** em `FLIGHT_DURATION` (após `São Paulo-Foz do Iguaçu`), exceção autorizada pelo Pedro. Nada removido nem reordenado. Sem chave no sentido inverso (as vizinhas não têm).
  `São Paulo-Rio de Janeiro` 1.0 · `São Paulo-Salvador` 2.4 · `São Paulo-Porto Seguro` 2.0 · `São Paulo-Gramado` 1.7.
- `src/test/flightDurationDomestic.test.ts` (novo, 4 testes): caminho `planFromAgent → buildDraftTrip`, 18–22/01/2027, 2 adultos + 2 crianças (8 e 12), SP, Conforto.

## Medição (cena)
| Cidade | Ida | Chegada (mesmo dia) | durationKnown | Antes |
|---|---|---|---|---|
| Rio de Janeiro | 08:00 | 09:00 | sim | 4h, 12:00 |
| Salvador | 08:00 | 10:24 | sim | 4h, 12:00 |
| Gramado | 08:00 | 09:42 | sim | 4h, 12:00 |
| Porto Seguro | 08:00 | 10:00 | sim | 11h, ida 23:00 |

Bateu com o esperado; o teste não foi ajustado. Porto Seguro na cena: **3 → 4 noites** de hotel (check-in 19/01 → 18/01).

## Gates
1. `tsc -p tsconfig.app.json --noEmit`: limpo.
2. `vitest run`: 100 arquivos, **994 passed**, 3 skipped, 1 todo, 0 failed (base 990 + 4 novos).
3. `npm run build`: ok (só o aviso de chunk > 500 kB, preexistente).
4. Matriz /smoke (84 linhas): **3 mudam, todas Porto Seguro** (gastro-cultura, praia-familia, cultura-aventura): R13, R15 (gastro-cultura PASS→WARN 23,6 km), R16, R17, R20. Rio, Salvador, Gramado: regras iguais. **Nenhum FAIL novo**; os 6 FAIL (Orlando e Foz do Iguaçu ×3) são preexistentes, lista idêntica antes/depois.
5. eslint no teste novo: sem problema.

## Fora do escopo (não tocado)
"1 escala" continua: vem de `hasDirectFlight` (`flightModel.ts:102`) e `buildFlowInput` não o define. Regras do motor e kinu-ai intocados.

## Deploy
Front apenas (Publish pelo botão do Lovable). Nenhuma edge function tocada; sem redeploy.

## Push do commit de código
```
To https://github.com/PedroContrucci/kinus-clan-compass
   6854b3f..a00dc50  main -> main
```

## Pendências
`STEP1-M29.md` segue solto na raiz (não commitado) porque as fatias b–g do M29 ainda usam o desenho; apagar ao fim do arco.
