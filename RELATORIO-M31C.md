# RELATORIO-M31C — roteiro criado pelo chat composto pelo agente (motor de reserva)
Commit de código: f34530c `feat(roteiro): viagem criada pelo chat é composta pelo agente, com o motor de reserva`

## Gates (saída real)
1. `tsc -p tsconfig.app.json --noEmit`: exit 0, sem saída.
2. `vitest run`: 103 arquivos · 1019 passed | 3 skipped | 1 todo · 0 failed (base 1004 + 15 novos). m22b* sem alteração (R14).
3. `npm run build`: ✓ built in 21.29s.
4. `git diff --stat`: só os arquivos do item 7 do STEP1 (8 alterados + composeTrip.ts + m31c-compor.test.tsx). Intocáveis e supabase/: 0 arquivos.
eslint: 0 problema novo (importItinerary 0/0, onboardingFlow 2/2, KinuAIContext 11/11, DraftCockpit 2/2 = antes/depois; arquivos novos limpos de erro).

## O que mudou
- src/lib/composeTrip.ts (novo): `composeDraft(stored, pedido)` nunca lança. Chama kinu-ai `mode:"compor"` pelo mesmo cliente e cabeçalhos do chat, 30 s (invoke.timeout + AbortController + corrida com relógio próprio).
- Filtro antes do encaixe: só reconhecido, sem lugar repetido, sem dia fechado (fechados dos fatos) e sem item antes da janela de chegada. Encaixe por `applyImportedDays`; o que sair marcado dia fechado/fora da janela é descartado e reencaixa (até 3 voltas). Depois: reconhecidos/dias < 2 → motor.
- `composedBy` ("agente"|"motor") por index signature; `importedFrom` removido da composta. Selo "Do seu roteiro" não aparece.
- `keepsItems` (importItinerary.ts): replanFor, retimeLegsFor e needsRegenerateConfirm usam importedFrom==='user' OU composedBy==='agente'.
- DraftCockpit: composta nunca aplica o voo sozinho (faixa "KINU encontrou … aplicar"); Regerar pede confirmação (texto da decisão 3) e grava composedBy:"motor".
- onboardingFlow: "N dias com N atividades do catálogo · roteiro montado pelo KINU AI".
- KinuAIContext: linha "Montando o roteiro com o catálogo…"; a viagem é gravada UMA vez, ao fim (decisão 1); pedido = última mensagem do usuário antes do clique.
- tripFacts (R8): datas dd/mm/aaaa (prefixo dd/mm do aviso removido); "Dia da volta" = min(janela, check-out): Rio 10:45, Lisboa 09:45. Snapshot atualizado.

## Resultados medidos (testes)
Rio: composta, 22 itens (Forte de Copacabana 09:30 sai por R10), logística intacta. Lisboa: composta, 26 itens, 0 aviso. R3 (6 casos): motor idêntico ao controle, sem toast, composedBy:"motor". Timeout: não resolve em 29.999 ms, resolve em 30.000 com motivo "timeout" e signal abortado. Cockpit: composta só marca pendente e preserva os itens ao aplicar; controle (motor) aplica sozinho.

## Telemetria (R13)
O mecanismo existe (trackEvent). Um evento `trip.composed` por criação: trip_id, composed_by, ms e motivo (só na reserva). Motivos: composicao_rala, erro, timeout, datas_nao_batem, cidade_fora_do_catalogo, encaixe_falhou, ou o motivo do servidor.

## Ressalvas
- O N de "atividades do catálogo" do cartão é a contagem que o cartão do motor já fazia (ids `day-N-…` inclui slots de logística: Rio 27 com 22 itens). Não mudei.
- Lisboa continua acima do teto (+1.008, decisão 5). Nada cortado.
- R12 (Wizard): prova estrutural (só KinuAIContext importa composeTrip; wizard/fluxo curto não citam "compor"); não renderizei o Wizard.
- Não medido: latência real, "abrir rascunho" (por construção não existe antes da gravação), fechar o app durante a espera.
- Sem redeploy: nenhuma edge function tocada.

## Push do código
```
To https://github.com/PedroContrucci/kinus-clan-compass
   7fc7447..f34530c  main -> main
```
