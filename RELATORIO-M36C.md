# RELATORIO-M36C — modo assistente visível (só front)
Commit: e65cd87 feat(assistente): modo assistente em tela inteira, com troca de modo (M36c)
Sem function, sem redeploy, sem ferramenta nova, sem dependência. Nada em src/data, hotelZones, michelinData, types/trip.
4030fd9 (checado antes): só adendo de push no RELATORIO-M36A2.md.

## Arquivos
Novos: src/lib/modoApp.ts · src/pages/Assistente.tsx · src/components/ai/KinuAIChatTela.tsx · SugestoesVazio.tsx ·
src/components/shared/VoltarAoAssistente.tsx · src/test/m36c-assistente.test.tsx
Tocados: App.tsx (rota, wrapper, Feedback, Voltar) · TopNav.tsx · Login.tsx (3 navigate) · KinuAIChat.tsx (+9 linhas) ·
KinuAIMessage.tsx (prop `larga`) · FeedbackButton.tsx (prop `semAba` + ouvinte) · HojeCard.tsx

## Textos visíveis
Modo assistente · Modo clássico · Voltar ao assistente · Feedback (cabeçalho) · Meu dia de hoje · Meu voo ·
Quero um roteiro → "Quero um roteiro para " · Tenho um roteiro pronto → "Tenho um roteiro pronto. Segue: "

## Decisões
2: Feedback coube em ~13 linhas → botão "Feedback" no cabeçalho abre o MESMO formulário (evento `kinu:abrir-feedback`);
   a aba flutuante some só em /assistente. 5: sem foco automático. 6: wrapper devolve null em /assistente (sem botão nem folha).
8: "Voltar ao assistente" fica à ESQUERDA, bottom 5.5rem+safe (acima da BottomNav); Feedback e botão do chat ficam à direita.
7 (como conferi): diff do KinuAIChat.tsx = só import, useNavigate e o botão novo; nenhuma classe/lógica existente mudou;
   m36a/m36a2/inicio passam sem edição. Não comparei pixels.
Mantive o painel clássico e criei KinuAIChatTela (não extraí ChatView): reaproveita Message/QuickActions/Emergency/Typing/provider.

## O que cada teste mediu (m36c, via App real, MemoryRouter não; history real)
a entrada "/" logado com modo assistente → /assistente, h-[100dvh], sem Início/hoje · b sem escolha → /inicio · c sem login → "/"
d em /assistente: sem aba Feedback, 1 só textarea (sem folha), Feedback do cabeçalho abre "Feedback Beta"
e troca→clássico mantém mensagem e navega; sem foco automático · f folha→"Modo assistente" preserva a conversa
g sem viagem: os dois botões preenchem o campo e não enviam · h viagem hoje: exatamente [Meu dia de hoje, Meu voo]; painel abre
i Voltar: só no clássico com modo assistente, classes left-4/bottom · j HojeCard: line-clamp-2 e ordem etiqueta→nome→Mapa (leitura do fonte)

## NÃO medi
360 px real (jsdom não tem layout: "≤2 linhas" garantido só por classe line-clamp-2) · teclado iOS/dvh/safe area · rolagem com painel alto
· aparência idêntica da folha clássica (só por diff) · sobreposição visual Voltar × conteúdo · eslint: 2 `any` antigos em FeedbackButton (linhas 31/166, não meus).

## Gates
tsc limpo · vitest 108 arquivos, 1060 passed, 0 failed · build ok

## Push (feat)
To https://github.com/PedroContrucci/kinus-clan-compass
   4030fd9..e65cd87  main -> main

## Adendo — push do docs
To https://github.com/PedroContrucci/kinus-clan-compass
   e65cd87..cbd4a0f  main -> main
