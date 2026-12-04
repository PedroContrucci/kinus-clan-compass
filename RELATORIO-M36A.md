# RELATORIO-M36A — painéis hoje e voo na conversa (sem modelo, só front)
Commit feat: 7224ce1 · nenhuma function, nenhum redeploy, nenhuma chamada ao modelo.

## Arquivos
novos: src/lib/visoes.ts · src/components/ai/PainelVisao.tsx · src/test/m36a-assistente.test.tsx · src/test/fixtures/hoje-paridade.json
editados: src/lib/hoje.ts (linhaHoje) · src/components/hoje/HojeCard.tsx (usa linhaHoje; variante `embutido`) · KinuAIMessage.tsx · KinuQuickActions.tsx · KinuAIContext.tsx (publicarPainel, sem invoke) · src/types/kinuAI.ts (`painel?` opcional)

## Textos visíveis (um por linha)
Meu dia de hoje
Meu voo
consultei: hoje
consultei: voo
Hoje não cai dentro desta viagem.
Sem voo encontrado ainda nesta viagem.
Abra uma viagem para eu mostrar.

## Texto medido de cada estado do voo (Lisboa 10-15/01/2027, 2 adultos + 2 crianças, teto R$ 25.000)
(a) pendente: com escala · chega 07:55 (+1) · ida + volta R$ 6.836/pessoa · R$ 27.344 para 4 pagantes · menor preço · preço de referência
    Análise: R$ 808 acima do teto com o voo estimado · R$ 11.352 acima com o voo encontrado
(b) aplicado: KINU escolheu: GOL · com escala · chega 07:55 (+1) · ida + volta R$ 6.836/pessoa · R$ 27.344 para 4 pagantes
(c) sem busca: Sem voo encontrado ainda nesta viagem.
(confirmado: "Voo confirmado · " + a linha de (b); código escrito, sem teste próprio)

## O que cada teste mediu (m36a-assistente, 9 testes)
a. 13/01 07:00, provider → chip → tela: "Hoje · dia 4 de 6 · Próximo 08:00 …", "consultei: hoje", 6 itens; invoke não chamado.
b. "Feito" no painel da conversa: item riscado e doneAt gravado no store.
c. 20/01: chip "Meu dia de hoje" ausente; "Meu voo" presente.
d. voo nos 3 estados (textos acima); em (a) o texto == pendingFlightLine(pendingFlightQuote) + analysisSummary, as funções do DraftCockpit. Em (b) == flightChoiceLine.
e. fixture com 10 casos escritos à mão (próximo, agora, concluído, feito pulado, sem duração 14:29/14:30, dia sem date, fora das datas antes/depois, itens fora de ordem) × linhaHoje.
+ sem viagem → "Abra uma viagem para eu mostrar."; hoje fora → texto de fora.
f. M35 (m35-hoje), Início e testes do chat passam sem edição de expectativa (suíte inteira).

## NÃO medi
- (a) contra o DraftCockpit renderizado na tela (comparei com as funções que ele chama, não com o DOM dele).
- Voo confirmado (source 'confirmed') por teste; voo com busca pendente só com estimativa.
- Navegador real/celular; layout da bolha. "Ver roteiro completo" fica oculto no painel (sem navegação nesta fatia).
- Chip só aparece com viagem aberta na tela ou escolhida na conversa; sem seleção nova.

## Gates
tsc limpo · vitest 106 arquivos, 1043 passed, 3 skipped, 1 todo, 0 failed · build ok (21,5 s) · eslint: 0 problemas novos (KinuAIContext.tsx já tinha 19, idem antes).
Obs.: uma rodada intermediária da suíte falhou 5 testes do arquivo novo porque fiz `git stash` durante ela; rerodada limpa, tudo verde.

## Push do feat
To https://github.com/PedroContrucci/kinus-clan-compass
   e6ea9ba..7224ce1  main -> main
