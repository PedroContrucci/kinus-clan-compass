# RELATORIO-M31B — kinu-ai: modo de composição

Commit `351cb29` feat(kinu-ai). Gates: tsc limpo · vitest 1004 passed / 0 failed (base 998 + 6 novos) · build ok · diff só index.ts (+55/−0), compose.ts, m31bCompose.test.ts. Testes que leem index.ts (kinuAiOrcamentoPrompt, m22b3) verdes sem alteração. Nenhuma chamada à Anthropic.

## index.ts (+55, nenhuma linha removida)
- +2 linhas: import de compose.ts (após o import de account.ts).
- +53 linhas: ramo `mode === "compor"` logo após `await req.json()`, DEPOIS de corsGate, sombra e checkRate (mesmos controles). 400 `{ok:false,motivo}` para cidade_fora_do_catalogo / fatos_invalidos (vazio ou >6000) / pedido_longo_demais (>2000). Catálogo inteiro via `renderCuratedCatalog(city, items, [])` (sem hotéis). Uma chamada, claude-sonnet-4-6, max_tokens 3000, tool_choice forçado. `{ok:false}` em: erro Anthropic (com status), max_tokens, sem tool_use, média < 2 itens/dia. Log `[compor] cidade dias itens descartados in out`.

## Tamanhos do catálogo (itens renderizados, ±100 chars de cabeçalhos de seção)
Rio: 76 itens, ~11,5k chars · Lisboa: 66 itens, ~10,8k chars. Nenhuma das duas passa de 80, então o "sem corte" é só garantia.

## Redeploy do kinu-ai — arquivos
supabase/functions/kinu-ai/index.ts · compose.ts (novo) · catalog.ts · account.ts
supabase/functions/_shared/http.ts · _shared/verifyKinuBetaJwt.ts · _shared/telemetry.ts
(placesPhoto.ts e placesUpstream.ts não são importados pelo index.)

## Sonda (após o redeploy)
Da raiz do repo: `/tmp/m31b/sonda.sh rio` ou `/tmp/m31b/sonda.sh lisboa` (payloads em /tmp/m31b/*.json; lê a chave do .env sem imprimir).

## Prompt de composição (compose.ts, `buildComposeSystem`)
```
Você monta o roteiro de uma viagem. Responda só chamando compor_roteiro. Nenhum texto.

REGRAS:
1. Você monta o roteiro de uma viagem. Responda só chamando compor_roteiro. Nenhum texto.
2. Use somente lugares do CATÁLOGO abaixo, com o nome escrito exatamente como está nele, inteiro, sem abreviar e sem acrescentar descrição. Um lugar por item. Nunca repita um lugar na viagem.
3. Respeite os FATOS DA VIAGEM: no dia da chegada, o primeiro item começa na hora indicada ou depois, e o dia é leve; no dia da volta, o último item termina até a hora indicada; não ponha um lugar num dia em que ele aparece em "não abrem"; em dia com aviso de feriado ou fechamento, prefira praia, parque, mirante e atração ao ar livre.
4. Em todo dia cheio: um café da manhã, um almoço começando entre 12:00 e 14:00 e um jantar começando entre 19:00 e 21:00, em lugares do catálogo da categoria certa. No dia da chegada: almoço se o primeiro item puder começar até 13:30, e jantar. No dia da volta: só café da manhã e, se couber, um item perto do hotel.
5. No máximo 3 passeios por dia cheio, além das refeições. Deixe pelo menos 1h30 entre o início de um passeio e o início do item seguinte; 2h30 quando for museu, aquário, parque grande, monumento com fila ou mirante de bondinho/trem.
6. Junte no mesmo dia os lugares do mesmo bairro ou de bairros vizinhos. Não volte no mesmo dia a um bairro de onde já saiu. Comece e termine os dias perto do hotel quando der.
7. Cubra os lugares que uma família espera ver na primeira vez na cidade. Se há crianças, inclua em cada dia cheio pelo menos um passeio bom para elas, quando o catálogo tiver.
8. Dinheiro: os preços do catálogo são por pessoa; multiplique como os FATOS mandam e mantenha a soma de refeições e passeios dentro do que sobra. Se não couber, mantenha os lugares essenciais e escolha as refeições mais baratas do catálogo.
9. Não invente horário de funcionamento, pôr do sol, nem informação que não esteja no catálogo ou nos fatos.

CATÁLOGO — <cidade>
<texto do catálogo>
```

## Push
```
To https://github.com/PedroContrucci/kinus-clan-compass
   c7973f3..351cb29  main -> main
```
