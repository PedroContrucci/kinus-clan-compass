# RELATORIO-M37B — guarda de nomes: corrige enganos e MARCA (nada troca a resposta)
Commit `74cea1a` feat(kinu-ai): guarda de nomes corrige enganos e marca nomes não verificados (M37b).

## Push (literal)
```
To https://github.com/PedroContrucci/kinus-clan-compass
   11da608..74cea1a  main -> main
```

## Gates
tsc limpo · vitest 115 arquivos, 1116 passed | 3 skipped | 1 todo, 0 failed (suíte inteira antes de mover `linhaNaoVerificado` de
KinuAIMessage.tsx para src/types/kinuAI.ts, por causa de aviso react-refresh; depois rodei m36*+m37* = 82 passed e tsc de novo) ·
build ok · `deno check kinu-ai/index.ts` ok · eslint nos arquivos tocados: 21 problemas, os mesmos 21 de antes (0 novos).
Testes novos: m37b-guarda-marca (corpus, correções, log, gancho) e m37b-linha-front (linha, histórico, lixo no campo).

## Medição — MESMO CORPUS USADO PARA CALIBRAR (sem holdout, decisão D5)
17 turnos reais + variante sem origem da P1. 4/4 que TÊM de ser acusadas saem `marked` (P6, P8, A2, aeroporto 11:18);
13/13 que TÊM de sair limpas saem `clean`. Isso NÃO é taxa de produção: as correções foram escritas olhando este corpus.
P1 com origem no perfil: limpa. P1 com "Origem padrão do perfil: NÃO INFORMADA": marcada com "São Paulo" (D1).
P8 marca LATAM e Gol. O negrito de P6–P12 e as quebras da A2 foram RECONSTRUÍDOS a partir do log.

## O que mudou (linhas)
- Gancho: `supabase/functions/kinu-ai/index.ts:1071` ("M37b — guarda de nomes: MARCA…", sem "MODO SOMBRA"); fontes incluem
  `gate.block` (account_context) em :1092; try/catch com falha aberta; nunca reatribui `assistantMessage`.
- Log: `index.ts:1098` → `[m37-guard] outcome=marked n=<N> cands=<JSON, ≤5×40>`; clean/error sem lista (`guardLogLine`, nameGuard.ts:172).
- JSON: `index.ts:1116` → `naoVerificados` (≤5, como o modelo escreveu, sem duplicata) só quando marked; `naoVerificadosMais` só
  se houver mais de 5. Ausente em clean e error.
- Correções (nameGuard.ts): (a) account_context nas fontes; (b) utilidades só se TODOS os tokens forem utilidade (inclui consulado,
  embaixada, delegacia, pronto-socorro, federal, CVV; "Polícia Civil" passa, "Hospital Civil" não); (c) frase comum fora, antes do
  split; (d) 1 letra e siglas FPS/UV/SPF/IOF/CPF/SUS/RG; (e) partir em → -> – — , ; / ( ).
- Registro: `telemetry.ts` `recordGuard` aceita clean | marked | error (flagged/flagged_multi saíram; sem SQL).
- Front: `KinuAIContext.tsx:526` guarda o campo na mensagem (sanitiza: só string, ≤5, ≤40); `KinuAIMessage.tsx:88` desenha a linha logo
  depois da "consultei:" (:82), mesma tipografia `mt-2 text-[11px] text-muted-foreground`. O histórico enviado é só role+content (testado).

## Textos visíveis
`não verificado pelo KINU: Galeão, GIG` · com mais de 5: `não verificado pelo KINU: a, b, c, d, e e mais 3` · sem ponto final.

## Redeploy (function primeiro) e Publish
Redeploy no Lovable, nomeando TODOS: `supabase/functions/kinu-ai/index.ts`, `supabase/functions/_shared/nameGuard.ts`,
`supabase/functions/_shared/telemetry.ts` (kinu-ai/catalog.ts e account.ts inalterados, mas sobem junto com a function).
DEPOIS: Publish do front (precisa; sem ele a linha não aparece). Front antigo ignora o campo novo.
Contagem: `select bucket_key, sum(hits) from rate_limits where fn='kinu-ai-guard' group by 1` → guard:clean, guard:marked, guard:error.

## Limites conhecidos
- "Azul" escapa (palavra do nome "Pavão Azul"); P8 marca 2 das 3 companhias (D3).
- Nome certo em lugar errado passa. Conselho de memória sem nome próprio passa (ex.: "evita dirigir à noite no Centro").
- Sem regra de emergência (D4): em emergência marca como em qualquer resposta; a linha não esconde nada.
- A guarda confere nome, não fato; o texto errado continua visível, com a linha ao lado.

## NÃO medido
Taxa de marcação em produção; outras cidades/dias/fases; falso positivo com nomes de outras cidades; latência; se a origem real da
conta estava informada; render da linha em celular real; o /cost (não tenho acesso ao medidor nesta sessão; trabalho foi só leitura,
harness local e testes, sem chamada à Anthropic nem à function).

## Adendo — push do commit docs (literal)
```
To https://github.com/PedroContrucci/kinus-clan-compass
   74cea1a..e46aa06  main -> main
```
