# RELATORIO-M36E — visões orçamento e dia, hora atual, integridade, fila
Commit do código: 8b149c9 (feat). Pré: pull ff ok; árvore só com STEP1 não rastreados.

## Arquivos tocados
`src/lib/visoes.ts` (visões orcamento/dia, `resolverPedidoPainel`, campo `rotulo`) · `src/lib/razaoLines.ts` (`linhaFinanceiro`) · `src/lib/hoje.ts` (`diaDoRoteiro`) · `src/components/cockpit/PainelResumo.tsx` (chama `linhaFinanceiro`) · `src/components/ai/{PainelVisao,KinuAIMessage,KinuQuickActions,SugestoesVazio}.tsx` · `src/contexts/KinuAIContext.tsx` · `src/types/kinuAI.ts` · `supabase/functions/kinu-ai/index.ts` · testes novos `m36e-visoes`, `m36e-hora-fila`; ajustados `inicio` (mock) e `m36c` (3º atalho).

## Ferramenta e regras (como ficaram)
- mostrar_painel: `visao` enum [hoje, voo, orcamento, dia]; `dia` integer ≥ 1; `quando` enum [amanha, ontem]; `foco` igual.
- Regra 18 +: "orcamento" só para SITUAÇÃO do dinheiro; cortar/ajustar/baratear/"cabe X?" NÃO usa painel (regras 13 e 16); "dia" com `dia` ou `quando`, nunca o número no texto; "dia" e "orcamento" em qualquer fase, "hoje" só DURANTE.
- HORA (no bloco DURANTE): "com 'agora HH:MM' no contexto, o próximo item de hoje é o primeiro com horário DEPOIS de agora; não apresente como próximo passo um item cujo horário já passou." Contexto: `, agora HH:MM` validado por /^([01]\d|2[0-3]):[0-5]\d$/.
- Integridade (dentro da regra de veracidade, antes de "Quebrar esta regra", posição intacta): "Vale para QUALQUER lugar específico (aeroporto, estação, hotel, bairro, loja): só cite nome próprio que esteja no catálogo, no <trip_context> ou em resultado de ferramenta; e não afirme o que existe lá, o que servem, se é bom ou se está aberto sem uma dessas fontes. Sem fonte, diga que não tem essa informação."

## Textos visíveis
"Meu orçamento" (fila e sugestões) · "consultei: orçamento" / "consultei: dia" (id segue `orcamento`/`dia`) · "Dia N de M · dd/MM · K itens." / "1 item" / "sem itens" · "Esta viagem vai do dia 1 ao dia M. Me diga qual deles você quer ver."

## Textos medidos
- Orçamento Rio (teto 12.000): "Orçamento R$ 12.000 · Planejado R$ 6.079 · Confirmado R$ 0 · Disponível R$ 5.921". Estourado (teto 3.000): "Disponível -R$ 3.079", formato do tile (`formatTileBRL`).
- Dia 2 Rio: "Dia 2 de 4 · 05/12 · 5 itens." · Dia 2 Lisboa: "Dia 2 de 6 · 11/01 · 3 itens."

## O que cada teste mediu
- m36e-visoes: atalho sem modelo; mostrar_painel orcamento com frase antes; painel × tiles montados (`FinanceiroTiles`) × linha do `PainelResumo` × `razaoBreakdown`/`analysisSummary`; estourado; dia 2 Rio/Lisboa (texto, itens, data); dia 9/0, `quando` sem viagem em curso, sem `dia` → frase única; dia vazio; singular; amanhã/ontem; dia de hoje vira "hoje" com HojeCard; chip na SugestoesVazio.
- m36e-hora-fila: `todayTime` "10:07" no corpo; regex (99:99, 24:00 rejeitados); textos de index.ts e posição da veracidade; fila nos 3 casos; fase no 1º dia, último dia, dia seguinte ao fim e antes; tela clássica aberta.

## O que NÃO medi
Modelo real escolhendo visão/parâmetros e obedecendo HORA/integridade (só texto e contrato); paridade da data do dia contra o `RoteiroDia` renderizado — comparei com a MESMA expressão de data de Viagens.tsx, não montei a aba; navegação ponta a ponta; custo em dólar do prompt (estimado ≈ +330 tokens).

## Item de fila (fora da missão): "abre meu roteiro" → Início
`setPendingNavigation({destino, ts})` nunca leva `tripId`; App.tsx:82-86 sem tripId vai a `/inicio`; Viagens.tsx:197 só troca a aba com `selectedTrip`. Proposta: passar `tripId` da viagem dos atalhos; risco: o `clearPendingNavigation` em 300 ms pode correr antes de Viagens montar. Não tocado.

## Redeploy (prompt ao Lovable)
Redeploy da edge function `kinu-ai`: mudou só `supabase/functions/kinu-ai/index.ts`; o bundle leva sem mudança `_shared/http.ts`, `_shared/verifyKinuBetaJwt.ts`, `_shared/telemetry.ts`, `kinu-ai/catalog.ts`, `kinu-ai/account.ts`, `kinu-ai/compose.ts`.
Prova: (1) corpo de /assistente em curso contém `agora HH:MM` na linha "FASE DA VIAGEM: DURANTE"; (2) "como está meu orçamento?" volta com ação mostrar_painel visao "orcamento".

## Gates
tsc limpo · vitest 112 arquivos / 1089 passed, 0 failed · `npm run build` ok · `deno check kinu-ai/index.ts` limpo (Deno disponível; corrigi `todayTime` no tipo do contexto) · eslint: contagem igual ao HEAD nos arquivos tocados.

## Push do código
```
To https://github.com/PedroContrucci/kinus-clan-compass
   7219f42..8b149c9  main -> main
```
