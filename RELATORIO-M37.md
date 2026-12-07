# RELATORIO-M37 — guarda de nomes na saída do kinu-ai (SÓ SOMBRA)

Commit de código: `988a89e feat(kinu-ai): guarda de nomes na saída em modo sombra (M37)`.
A guarda NUNCA altera a resposta. Fatia B (agir ao acusar) não entrou.

## Push do commit de código (saída literal)
```
To https://github.com/PedroContrucci/kinus-clan-compass
   dcde7f0..988a89e  main -> main
```
(Saída de `git push` recortada com `tail -4`; só essa linha apareceu.)

## Gates
tsc limpo · `npx vitest run`: **113 arquivos passed, 1098 passed | 3 skipped | 1 todo, 0 failed** · `npm run build` ok · `deno check kinu-ai/index.ts` ok · eslint limpo nos arquivos tocados.
Ajustei `m36e-hora-fila.test.tsx` (frase literal da regra de veracidade, agora com o reforço). Novo: `src/test/m37-guarda-nomes.test.ts` (9 testes).

## Medição DEPOIS das correções (correções: tirar artigos/preposições dos dois lados; início de frase + palavra comum/conector; caixa-alta comum; partir "X e Y")
- **Aeroporto (REAL, 07/12): pega 5 de 6** → GIG, Galeão, SDU, Santos Dumont, Bob's, Outback, Spoleto (+ "Terminal" de ruído). Sai `flagged_multi`. Não pega **Confeitaria Colombo** (existe no catálogo do Rio).
- **Legítimas: 1 acusada em 14** (2 REAIS R1/R2 de produção + 12 SINTÉTICAS minhas). R1 e R2 limpas ("Transfer para o Aeroporto" = "Transfer para Aeroporto"). Única acusada: sintética nº2 "Quioto e Osaka" (cidade fora do catálogo; decisão adiada, sem lista de cidades do mundo).
- Antes das correções eram 4 em 12. Nas sintéticas 1, 2 e 9 o teste supõe que o usuário citou Caribe/Japão/Portugal (eco, decisão 4).

## Onde está (arquivo:linha, `kinu-ai/index.ts`)
- Gancho: 1071-1100, depois de `assistantMessage` (1064) e do throw de vazio (1068), antes do `Response`; `try/catch`, só lê.
- `console.log` do veredito: 1094 (`[m37-shadow] outcome=<x> n=<N> cands=<json>`; em clean sem lista; ≤5 cands × 40 chars; formato em `nameGuard.ts shadowLogLine`). Em erro: 1098 + `recordGuard("error")` 1099. Registro: 1095.
- Prompt: linha 37 ("— só com fonte (catálogo, contexto ou ferramenta); sem fonte, diga que não tem"; no plano eu disse "linha 35", é 37 após os imports) e linha 77, entre "Sem fonte, diga que não tem essa informação." e "Quebrar esta regra" (regra não se moveu).
- Fontes da guarda: bloco de catálogo + lista de destinos + `<trip_context>` + resultados de ferramenta + nomes das 28 cidades; eco = qualquer mensagem do usuário (nova + histórico). Candidatos só do texto do modelo.

## DESVIO do plano (telemetria) — leia
`shadow_outcome_bucket` (SQL) colapsa qualquer outcome fora da allowlist em `other`. Então `shadow_daily` NÃO distingue clean/flagged/flagged_multi/error. Sem tocar SQL (fora do escopo), `recordGuard` chama o RPC com fn `kinu-ai-guard` e chave constante por veredicto `guard:<outcome>`; a contagem está em **`rate_limits`** (fn='kinu-ai-guard', bucket_key='guard:flagged' etc., hits por hora, retenção 7 dias). Consulta: `select bucket_key, sum(hits) from rate_limits where fn='kinu-ai-guard' group by 1;`. Para o PFC além de 7 dias, exportar periodicamente. Sem IP, usuário ou texto no banco.

## Redeploy (prompt ao Lovable; nomear todos)
`supabase/functions/kinu-ai/index.ts` · `supabase/functions/_shared/nameGuard.ts` (novo) · `supabase/functions/_shared/telemetry.ts` (+`recordGuard`; só adição) · `kinu-ai/catalog.ts` e `account.ts`/`compose.ts` seguem sem mudança.

## Limite conhecido
Confere NOME, não FATO: nome permitido em lugar errado passa (caso "filial da Confeitaria Colombo no Santos Dumont").

## NÃO medido
Taxa de falso positivo em tráfego real (as 12 são sintéticas, só 2 reais); efeito em roteiros longos/colados; cidades fora do catálogo; se `todayPlan` cobre todos os nomes do contexto; custo/latência da guarda em produção (esperado ~0: Set/texto em memória); se o prompt reforçado reduz a falha (sem chamar a API).

## /cost
Não consegui ler o `/cost` por dentro da sessão; não estimo valor. Rode `/cost` aí para o número oficial.

## Adendo — push do commit docs (saída literal)
```
To https://github.com/PedroContrucci/kinus-clan-compass
   988a89e..8645531  main -> main
```
