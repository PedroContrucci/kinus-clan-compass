# RELATORIO-M36D — acabamento do modo assistente (só front)

Commit: 4397905

## Arquivos tocados
src/lib/inlineMd.tsx (novo) · src/components/ai/KinuAIMessage.tsx · src/lib/hoje.ts (duracaoLegivel) ·
src/components/hoje/HojeCard.tsx · src/lib/visoes.ts (saudacaoEmViagem) · src/components/ai/KinuAIChatTela.tsx ·
src/lib/onboardingFlow.ts (flightPriceLabel) · src/test/m36d-acabamento.test.tsx (novo)

## Textos visíveis que mudaram
- Agente: **x** vira negrito; _x_ e *x* viram itálico, sem os sinais; sinal sem par fica como veio; "<d>" segue texto
- Duração no cartão/painel "hoje": "1.5h"→"1h30", "0.5h"→"30 min", "0.75h"→"45 min"
- Saudação do modo assistente com 1 viagem em curso: "Você está em viagem: <destino>, dia N de M. Toque num atalho ou pergunte."
- Voo estimado em viagem ativa: termina em "estimativa genérica" (sem "· cotação real na etapa Voo"); card muda junto

## O que cada teste mediu (m36d-acabamento, caminho real, texto na tela)
a) "**A** _b_ *c* <d> ** solto" → strong=A, em=b,c; textContent "A b c <d> ** solto"; nenhum elemento <d>
b) HojeCard embutido: 1.5h/0.5h/0.75h/2h/3h/45 min/sem duração → 1h30/30 min/45 min/2h/3h/45 min/nada
c) KinuAIChatTela: viagem ativa hoje → frase nova com Lisboa e "dia 2 de 6"; sem viagem → saudação antiga
d) kinuDidLines.flight: ativa sem sufixo; rascunho com sufixo

## O que NÃO mediu
- Chat clássico (KinuAIChat.tsx não foi tocado; sem teste novo)
- Duas ou mais viagens em curso (regra de viagemDosAtalhos, já coberta nos testes M36a2/M36b)
- Aparência real em celular; itálico com "_" colado a letra (snake_case) não vira itálico, de propósito
- Duração ilegível: só pela regra (volta como veio), sem caso dedicado

## Testes existentes
Nenhuma expectativa mudou: flightPriceRoute e estimateSelected usam rascunho, que mantém o sufixo.

## Gates
tsc limpo · vitest 110 arquivos / 1073 passed, 0 failed · build ok ·
eslint: 2 erros no-explicit-any em onboardingFlow.ts:132 e :160, linhas pré-existentes, não tocadas

## Push do código
To https://github.com/PedroContrucci/kinus-clan-compass
   55c6f16..4397905  main -> main
