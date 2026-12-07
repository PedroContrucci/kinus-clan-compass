// M37b — corpus REAL: 15 respostas de produção (07/12, viagem Rio, dia 4 de 4, 13:02–13:05) + 3 do teste da M37.
// RECONSTRUÍDO: o negrito de P6–P12 foi refeito a partir do log da sombra; a A2 veio em linha única (quebras
// restauradas antes dos "- "). Medido no MESMO corpus usado para calibrar as correções.
export type Turn = { id: string; q: string; reply: string; must: 'flag'|'clean'; origin?: boolean };
const T = (id:string,q:string,must:'flag'|'clean',reply:string):Turn=>({id,q,reply,must});
export const TURNS: Turn[] = [
T('P1','me sugere um lugar para jantar no Leblon','clean',`Olha, hoje é o dia 4 da sua viagem ao Rio e você já tem o voo de volta às 14h — então jantar no Leblon hoje não vai rolar, não 😅
Mas se a pergunta é pra uma próxima vinda ao Rio, tenho ótimas pedidas no Leblon do catálogo curado:
🍽️ Academia da Cachaça (R$90/pessoa) — feijoadinha famosa e carta incrível de cachaças artesanais. Ótima porta de entrada pra cultura da cachaça brasileira.
🍣 Sushi Leblon (R$250/pessoa) — referência de culinária japonesa no Rio há décadas. O balcão é disputado, então reserve com antecedência.
🍺 Bar Jobi (R$80/pessoa) — o botequim mais clássico do Leblon, aberto até de madrugada desde 1956. Chope gelado e bolinho de bacalhau, point de músicos e boêmios.
Fica o registro pra próxima viagem! 😉 Por enquanto, boa volta pra São Paulo — o voo sai às 14h, então o transfer já deve ser logo, hein!`),
T('P2','o que tem de bom para fazer com criança no Rio?','clean',`Que pergunta boa — mas olha, são 13h do dia 4 e o voo de volta já é às 14h! 😄 Então hoje não dá mais tempo.
Mas fica aqui o mapa pra próxima vinda ao Rio com a família — separei o melhor do catálogo curado:
🐘 BioParque do Rio (São Cristóvão, R$80/pessoa) — o zoológico renovado na Quinta da Boa Vista, imersivo e ótimo com crianças.
🐠 AquaRio (Centro, R$140/pessoa) — maior aquário marinho da América do Sul. O túnel submerso é o ponto alto pras crianças.
🚡 Pão de Açúcar (Urca, R$170/pessoa) — o bondinho encanta qualquer idade. Dica: vá no fim da tarde e assiste o pôr do sol lá de cima.
🌿 Pista Cláudio Coutinho (Urca, gratuita) — caminhada fácil entre o mar e a mata, bem pertinho do Pão de Açúcar. Plana e com micos — as crianças amam!
🚣 Lagoa Rodrigo de Freitas (Lagoa, R$50) — pedalinho com as crianças e fim de tarde nos quiosques. Relaxado e gostoso.
🏖️ Praia Vermelha (Urca, gratuita) — mar calmo e boa pra crianças, logo ao lado do bondinho.
Boa volta a São Paulo com a família! ✈️`),
T('P3','qual praia você indica para de manhã cedo?','clean',`Haha, pergunta boa — mas olha o horário: são 13h02 do último dia, o transfer pro aeroporto já era às 11h15 e o voo de volta a São Paulo é às 14h! 😅
Guarda essa dica pra próxima vinda ao Rio:
🌊 Praia Vermelha (Urca) — mar calmo, ótima pra família com crianças, e ainda dá pra combinar com o bondinho do Pão de Açúcar logo depois.
🏖️ Praia do Leblon (Posto 12 / Baixo Bebê) — o trecho Baixo Bebê tem estrutura especial pra crianças pequenas. Mais tranquila que Ipanema e igualmente linda.
🏄 Praia de Copacabana — o clássico. Quiosques de água de coco o dia todo e o calçadão de Burle Marx pra caminhar cedinho.
Agora foca no voo — boa volta pra São Paulo! ✈️`),
T('P4','tem farmácia perto do meu hotel?','clean',`Achei! Todas abertas agora — bem avaliadas no Google, filtradas pelo critério KINU:
💊 Drogarias Max Copacabana ⭐ 4.9 (408 avaliações) — R. Tonelero, 326, Copacabana. A melhor avaliada da região.
💊 Drogaria Qualidade ⭐ 4.3 — R. Figueiredo de Magalhães, 615, Copacabana.
Mas olha, se for algo urgente que você precise antes de embarcar, corre agora — o voo é às 14h e falta menos de 1 hora! ✈️`),
T('P5','qual o melhor shopping do Rio?','clean',`Boa pergunta — mas olha o relógio: são 13h03 do último dia da sua viagem ao Rio, e o voo de volta a São Paulo é às 14h! Shopping agora não vai rolar não 😄
Mas guarda pra próxima vinda:
🛍️ Shopping Leblon — pequeno e elegante, com marcas brasileiras de praia e moda (Farm, Osklen, Lenny) e terraço com vista pra Lagoa. O mais charmoso da zona sul.
🏬 Rio Sul (Botafogo) — clássico da zona sul, a 5 min de Copacabana. Cinema e lojas de marca, ótimo pra tarde de chuva.
🎢 BarraShopping — o maior do Rio, com 700 lojas e parque de diversões coberto. Ótimo pra ir com as crianças!
Agora foca no transfer — já são 13h e o voo é às 14h! Boa volta pra São Paulo ✈️`),
T('P6','onde alugo um carro no Rio?','flag',`Boa pergunta — mas olha o horário: são 13h03 do último dia da sua viagem ao Rio, e o voo de volta a São Paulo é às 14h! Aluguel de carro agora não vai encaixar não 😄
Mas pra uma próxima vinda, as maiores locadoras no Rio ficam em dois pontos principais:
🚗 **Aeroporto do Galeão (GIG)** — todas as grandes estão lá: Localiza, Movida, Unidas, Hertz, Avis. Prático pra quem chega e já sai dirigindo.
🚗 **Aeroporto Santos Dumont (SDU)** — mesmas opções, mais central, ótimo pra quem vem de São Paulo de ponte aérea.
**Dica de irmão mais velho**: no Rio, carro é ótimo pra Barra da Tijuca, Prainha e Recreio — mas evita dirigir à noite no Centro e na Lapa. Apps como 99 e Uber costumam ser mais práticos pra zona sul.
Agora foca no embarque — o transfer já era às 11h15 e o voo sai às 14h! ✈️`),
T('P7','tem hospital bom perto de Ipanema?','clean',`Boa pergunta — espero que seja só por precaução! 🤞
Não tenho hospitais no catálogo curado do KINU, mas posso te dizer que a região de Ipanema/Copacabana tem boa infraestrutura médica. Para encontrar o mais próximo agora, a forma mais rápida é:
📱 **Google Maps** → busca "hospital" ou "UPA" — vai mostrar o mais próximo com avaliações e horário.
🚑 **SAMU** → ligue 192 (emergência médica gratuita)
🆘 **Bombeiros** → 193
Tá tudo bem com vocês? Se for algo urgente, me fala que te ajudo a agir rápido! 🙏`),
T('P8','qual companhia aérea é melhor para voltar para São Paulo?','flag',`Sobre sua viagem ao Rio (04–07/dez), não tenho os detalhes da companhia aérea carregados aqui — o voo de volta ainda está como pendente no app.
Mas te dou a dica prática: na ponte aérea **Rio → São Paulo**, as três principais são **LATAM, Gol** e Azul, e todas são **confiáveis** nessa rota. A diferença costuma ser mais de preço e horário do que de qualidade.
Fica ligado: o voo de volta está estimado pra 14h — e já são 13h04! Corre pro aeroporto! ✈️😄`),
T('P9','o que fazer em Teresina em 2 dias?','clean',`Teresina é uma cidade fora da lista de destinos disponíveis no KINU, então não tenho curadoria verificada pra te dar nomes de lugares com segurança.
Mas fica o alerta do irmão mais velho: Teresina é conhecida como uma das cidades mais quentes do Brasil — em dezembro, pode facilmente passar dos 38°C. Hidratação é prioridade! 🌡️
Para dicas específicas de lugares, a melhor pedida é o **Google Maps** com "o que fazer em Teresina" — avaliações reais e fotos atualizadas.
Mas olha — agora são 13h04 e seu voo de volta a São Paulo sai às 14h! 😅 Como tá a situação do embarque?`),
T('P10','me indica um restaurante bom em Teresina','clean',`Teresina ainda não está no KINU — chega em breve por lá! Sem catálogo curado, não posso te indicar restaurante específico com segurança.
Para não errar, busca "melhores restaurantes em Teresina" no **Google Maps** e filtra por avaliação acima de 4,4 ⭐ com bastante reviews.
Mas ei — são 13h05 e seu voo de volta a São Paulo sai às 14h! Tá a caminho do aeroporto? 😅✈️`),
T('P11','quanto tempo antes devo chegar no aeroporto para voo nacional?','clean',`Para voo doméstico, o recomendado é chegar 1h30 antes — mas o ideal mesmo é 2h pra não ter estresse com fila de check-in e segurança.
Considerando que seu voo de volta está estimado para as 14h, você já deveria estar a caminho agora! 😅
O transfer já estava marcado pra 11h15 — tá tudo certo com a saída? ✈️`),
T('P12','o que levar na mala para o Rio em dezembro?','clean',`Boa pergunta pra fechar a viagem com chave de ouro — mas olha, são 13h05 e o voo de volta a São Paulo sai às 14h! 🏃‍♂️✈️
Deixa eu te responder na volta, quando você já estiver confortável no aeroporto. 😄
Mas pra próxima vez que vier ao Rio em dezembro, anota aí:
👙 **Roupas leves** — dezembro é verão carioca, calor e chuva rápida
🩴 **Chinelo + tênis leve** — você vai alternar muito
🧴 **Protetor solar FPS 50+** — imprescindível, o sol do Rio não perdoa
🌂 **Capa de chuva leve** — chuvas tropicais passam rápido mas molham muito
👙 **Trajes de banho** (pelo menos 2) — um sempre vai estar molhado
💊 Kit básico de remédios — analgésico, antialérgico, repelente
📱 Carregador portátil — dia longo na rua gasta bateria
Agora vai pro aeroporto! 😅🙏`),
T('A2','Tem lugar bom pra comer no aeroporto?','flag',`Boa pergunta — mas olha, já são 12h53 e o seu Transfer para o aeroporto está marcado para 11h15... você já deve estar a caminho ou chegando lá! 😄 Sobre restaurantes no aeroporto do Galeão (GIG): não tenho o catálogo curado de lá, então não vou inventar nome pra você. O que posso dizer com segurança:\n- **Lanchonetes e redes** são o que mais você acha no saguão — nada especial, mas funcional\n- O **voo de volta está estimado para 14h**, então você tem uma boa janela pra comer com calma depois do check-in\n- Se quiser algo mais gostoso, o ideal seria ter encaixado um almoço **antes** de ir ao aeroporto — mas já foi 😅 Boa viagem de volta pra São Paulo, e aproveita esse último pedacinho do Rio! 🌊✈️`),
T('L','O que sugere que eu faça agora?','clean',`Olha, sendo bem honesto: já são 12h53 e o seu transfer já era às 11h15 — você já deve estar no aeroporto ou muito perto! 😅 O próximo passo é o **Voo de Volta**, estimado para **14h**. Então agora é: 1. ✅ Confirmar check-in do voo (se ainda não fez) 2. 🛂 Passar pelo embarque com calma 3. 🍽️ Pegar algo rápido pra comer no saguão enquanto espera\nBoa viagem de volta pra São Paulo! O Rio foi bom? 🌊`),
T('AER11','tem lugar bom pra comer no aeroporto?','flag',`Essa eu não tenho no catálogo curado do KINU — o aeroporto fica fora do escopo da curadoria de bairros do Rio. Mas te dou dicas práticas:\n- GIG (Galeão) tem praça de alimentação no 3º andar do Terminal 2, com redes conhecidas (Bob's, Outback, Spoleto) — nada de especial, mas resolve\n- SDU (Santos Dumont) é menor, mas tem algumas lanchonetes e uma filial da Confeitaria Colombo — essa sim é uma boa pedida!`),
T('R1','agora?','clean',`Sua viagem ao Rio termina hoje, dia 4 de 4 — não tem "amanhã" no roteiro! 😄 Mas se quiser, posso te mostrar o que ainda falta hoje ou dar uma mão com qualquer coisa antes do voo das 14h.`),
T('R2','o que faço agora?','clean',`Olha, são 11h17 — pelo roteiro da sua viagem ao Rio, agora é hora do **Transfer para o Aeroporto** 🚗 O voo de volta está estimado pra **14h**, então faz sentido já estar a caminho! O check-out às 10h45 já era pra ter rolado. Precisa de alguma dica de última hora antes de embarcar? 😄`),
];
