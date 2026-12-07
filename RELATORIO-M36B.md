# RELATORIO-M36B — o agente conhece a viagem em curso e escolhe o painel
Commit feat: `cd38156`.
## Arquivos tocados
`src/lib/tripContext.ts` (novo, `tripContextFromTrip`) · `src/pages/Viagens.tsx` (+2/−44: só a chamada e o import) ·
`src/contexts/KinuAIContext.tsx` · `supabase/functions/kinu-ai/index.ts` · `src/test/m36b-assistente.test.tsx` (novo).
## Definição da ferramenta (KINU_TOOLS, fora de SERVER_RESOLVED_TOOLS)
`mostrar_painel` — visao enum ["hoje","voo"] (obrigatória), foco string opcional; "O app monta o painel com os dados reais; você NÃO recebe os dados."
## Regra de prompt (linha 18)
`18. PAINÉIS: com <trip_context> presente. Se a viagem está em curso hoje (FASE DA VIAGEM: DURANTE) e a pergunta é sobre o roteiro de hoje (...) → mostrar_painel(visao "hoje"). Se ... voo ... → mostrar_painel(visao "voo"); pedido de checar preço de voo continua na regra 11. (...) no MÁXIMO UMA frase curta de ligação, SEM número, SEM horário e SEM nome de lugar. Pedido de sugestão, de dica ou de mudança no roteiro continua como antes, sem painel.`
Troquei "fase DURANTE" pela expressão exata do `<trip_context>`: **"FASE DA VIAGEM: DURANTE"** (index.ts, bloco DURANTE).
Fallback do servidor ("Posso propor essa mudança…") agora ignora `mostrar_painel`.
## Comportamento
- Sem tela aberta: `viagemDosAtalhos` (em curso hoje OU escolhida no chip; "none" = sem viagem) → `tripContextFromTrip` →
  context, itineraryDays, catálogo e `activeTripId` saem como na viagem aberta. Corpo medido: ~24,7k chars (antes 738).
- Painel: balão da frase do modelo (só se passar na guarda: sem dígito/"R$", ≤140) → balão da máquina idêntico ao atalho ("consultei: hoje|voo" + painel).
- Textos visíveis novos: nenhum.
## Testes (m36b-assistente, 9) — o que mediram
paridade (helper == cópia fiel do inline antigo, 3 abas) · a. em curso: corpo com roteiro/plano de hoje/catálogo/activeTripId ·
a2. chip fora das datas: fase "antes" + roteiro · a3. "none"/nenhuma em curso: context null · b. hoje · c. voo (sem balão extra) ·
d. R$/dígito/141 chars descartadas, limpa mantida · d2. outra ação não se perde · e. visão desconhecida: texto normal, sem painel.
## NÃO medi
Modelo real escolhendo a ferramenta (sem API); preço real; 429 pelo caminho real (front mostra "Ops…", não o texto de 30/h);
resposta vazia + visão inválida não gera balão nenhum (nada quebra, mas a pessoa não vê resposta).
## Redeploy do kinu-ai (imports reais de index.ts)
`supabase/functions/kinu-ai/index.ts` (ÚNICO alterado) + sem mudança: `kinu-ai/catalog.ts`, `kinu-ai/account.ts`, `kinu-ai/compose.ts`,
`_shared/http.ts` (AINDA entra: `corsGate`), `_shared/verifyKinuBetaJwt.ts`, `_shared/telemetry.ts`.
Prova: citar a linha `18. PAINÉIS: com <trip_context> presente.` e `name: "mostrar_painel"`.
## Gates
tsc limpo · vitest 109 arquivos / 1069 passed, 0 failed · build ok · `deno check` ok · eslint: sem problema novo líquido
(2 `as any` migraram de Viagens.tsx para tripContext.ts; baseline 50 → 50 nos arquivos tocados).
## Push do feat
```
To https://github.com/PedroContrucci/kinus-clan-compass
   063ad7f..cd38156  main -> main
```

## Adendo — push do RELATORIO-M36B
```
To https://github.com/PedroContrucci/kinus-clan-compass
   cd38156..f4feafb  main -> main
```
