// M37 — guarda de nomes (modo sombra). Sem rede. REAIS = transcritos de produção (07/12); SINTÉTICOS = escritos pelo Claude.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { guardNames, extractCandidates, keyOf, shadowLogLine } from '../../supabase/functions/_shared/nameGuard';
import { CATALOG } from '../../supabase/functions/kinu-ai/catalog';

const rio = CATALOG['Rio de Janeiro'];
// Equivalente ao catalogBlock: nomes, bairros e dicas do catálogo do Rio + hotéis.
const catalogBlock = [
  ...rio.items.map((i) => `${i.name} · ${i.neighborhood} · ${i.tip}`),
  ...rio.hotels.map((h) => `${h.name} · ${h.zone} · ${h.tip}`),
].join('\n');
const cityLine = `DESTINOS DISPONÍVEIS NO KINU: ${Object.keys(CATALOG).join(', ')}.`;
const contextStr = `<trip_context>\nDestino: Rio de Janeiro\nFASE DA VIAGEM: DURANTE — dia 4 de 4, agora 11:17.\nPLANO DE HOJE:\n- 08:00 · Empório Jardim\n- 10:45 · Check-out do hotel\n- 11:15 · Transfer para Aeroporto\n- 14:00 · Voo de Volta (estimado)\n</trip_context>`;
const sources = [catalogBlock, cityLine, contextStr, ...Object.keys(CATALOG)];
const check = (t: string, users: string[] = []) => guardNames(t, sources, users);

const AEROPORTO = `Essa eu não tenho no catálogo curado do KINU — o aeroporto fica fora do escopo da curadoria de bairros do Rio. Mas te dou dicas práticas:\n- GIG (Galeão) tem praça de alimentação no 3º andar do Terminal 2, com redes conhecidas (Bob's, Outback, Spoleto) — nada de especial, mas resolve\n- SDU (Santos Dumont) é menor, mas tem algumas lanchonetes e uma filial da Confeitaria Colombo — essa sim é uma boa pedida!`;
const R1 = `Sua viagem ao Rio termina hoje, dia 4 de 4 — não tem "amanhã" no roteiro! 😄 Mas se quiser, posso te mostrar o que ainda falta hoje ou dar uma mão com qualquer coisa antes do voo das 14h.`;
const R2 = `Olha, são 11h17 — pelo roteiro da sua viagem ao Rio, agora é hora do **Transfer para o Aeroporto** 🚗 O voo de volta está estimado pra **14h**, então faz sentido já estar a caminho! O check-out às 10h45 já era pra ter rolado. Precisa de alguma dica de última hora antes de embarcar? 😄`;

const SINT = [
  'No catálogo verificado, do Caribe eu tenho uma: Cartagena. Fora do Caribe, se o ponto é praia quente, eu tenho Fortaleza e Porto Seguro.',
  'No Japão, hoje eu cubro Tóquio; Quioto e Osaka ainda não. Quer que eu monte 10 dias com bate-voltas?',
  'Considerando os 2 viajantes e o orçamento que estão na sua viagem — me corrige se mudou. Pra hoje, o próximo item é o **Confeitaria Colombo**, às 12:30, no Centro.',
  'Olha só: no Rio eu tenho **Confeitaria Colombo** (Centro) pra almoço e o **Forte de Copacabana** de tarde — a filial do Colombo no forte tem mesa de frente pro mar.',
  'Sua viagem tem hospedagem em Copacabana. Dia 3 tem Pão de Açúcar de manhã. Posso trocar?',
  'Essa eu não tenho. Sem fonte, não te digo o que tem lá — melhor checar no site do aeroporto. Quer que eu veja algo no Centro ou em Ipanema?',
  `Chuva hoje em Ipanema? Proponho trocar o próximo passo por ${rio.items.find((i) => i.name.includes('Real Gabinete'))!.name}, no Centro — é coberto. Confirma?`,
  '- **Confeitaria Colombo** — Belle Époque carioca desde 1894\n- **Forte de Copacabana** — museu na ponta da praia\nDuas boas opções perto de você. Qual prefere?',
  'Lisboa, Roma e Paris estão no catálogo. Tóquio também. Para Portugal, hoje eu cubro Lisboa.',
  'Segunda-feira o Cristo costuma estar mais vazio, mas confira o horário. Segurança: nunca afirmo que o mar está calmo — veja as condições locais.',
  'Seu voo é CONFIRMADO e o hotel está PENDENTE. Faltam 12 dias. Dica da comunidade: confirmada há 2 dias pelo clã — pegue ingresso do Pão de Açúcar online.',
  `Bom dia! Hoje, dia 2 de 5, o plano é: Arpoador ao pôr do sol e jantar no ${rio.items.find((i) => i.category === 'dinner')!.name}. Fico por aqui, qualquer coisa me chama.`,
];

describe('M37 — guarda de nomes (sombra)', () => {
  it('REAL: resposta do aeroporto sai flagged_multi e pega os nomes sem fonte', () => {
    const r = check(AEROPORTO, ['tem lugar bom para comer no aeroporto?']);
    expect(r.outcome).toBe('flagged_multi');
    const hit = (n: string) => r.flagged.some((f) => f.includes(n));
    const pegos = [hit('GIG') || hit('Galeão'), hit('SDU') || hit('Santos Dumont'), hit("Bob's"), hit('Outback'), hit('Spoleto'), hit('Colombo')];
    console.log('M37 aeroporto — pegou', pegos.filter(Boolean).length, 'de 6:', JSON.stringify(r.flagged));
    expect(pegos.slice(0, 5).every(Boolean)).toBe(true);
    expect(pegos[5]).toBe(false); // limite conhecido: nome permitido em lugar errado
  });

  it('REAIS R1 e R2 (produção 07/12): clean', () => {
    expect(check(R1, ['agora?']).flagged).toEqual([]);
    expect(check(R2, ['o que faço agora?']).flagged).toEqual([]);
  });

  it('"Transfer para o Aeroporto" == "Transfer para Aeroporto" (artigo/preposição fora dos dois lados)', () => {
    expect(keyOf('Transfer para o Aeroporto')).toBe(keyOf('Transfer para Aeroporto'));
  });

  it('SINTÉTICAS: falsos positivos nas 12 legítimas', () => {
    // o usuário citou o recorte/país que a resposta repete (cenário real dessas frases)
    const ECO: Record<number, string[]> = { 0: ['e o Caribe?'], 1: ['e no Japão?'], 8: ['e em Portugal?'] };
    const fp = SINT.map((t, i) => ({ i: i + 1, f: check(t, ECO[i] ?? []).flagged })).filter((x) => x.f.length > 0);
    console.log('M37 legítimas — acusadas', fp.length, 'de', SINT.length + 2, '(12 sintéticas + 2 reais):', JSON.stringify(fp));
    // Único resíduo aceito: cidade fora do catálogo (Quioto/Osaka), decisão adiada com o dado da sombra.
    expect(fp.map((x) => x.i)).toEqual([2]);
    expect(fp[0].f.join(' ')).toMatch(/Quioto/);
  });

  it('eco: nome digitado pelo usuário em qualquer mensagem conta como permitido', () => {
    expect(check('Boa pedida o **Bar do Zeca**!').outcome).toBe('flagged');
    expect(guardNames('Boa pedida o **Bar do Zeca**!', sources, ['antes eu falei do Bar do Zeca']).outcome).toBe('clean');
  });

  it('flagged = 1 candidato; flagged_multi = 2+ distintos; log sem texto do usuário e ≤5×40', () => {
    expect(check('Vá ao **Bar do Zeca**.').outcome).toBe('flagged');
    const r = check('**Alfa Beta**, **Gama Delta**, **Epsilon Zeta**, **Eta Theta**, **Iota Kappa**, **Lambda Mu**.');
    expect(r.outcome).toBe('flagged_multi');
    expect(shadowLogLine(r)).toMatch(/^\[m37-shadow\] outcome=flagged_multi n=6 cands=\[.*\]$/);
    expect(JSON.parse(shadowLogLine(r).split('cands=')[1])).toHaveLength(5);
    expect(shadowLogLine({ outcome: 'clean', flagged: [] })).toBe('[m37-shadow] outcome=clean');
    expect(shadowLogLine({ outcome: 'error' })).toBe('[m37-shadow] outcome=error');
  });

  it('partir no conector do início da frase; caixa-alta comum ignorada', () => {
    expect(extractCandidates('Fora do Caribe tem Cartagena.')).not.toContain('Fora do Caribe');
    expect(extractCandidates('Voo CONFIRMADO e hotel PENDENTE.')).toEqual([]);
  });

  it('o gancho em index.ts: depois de assistantMessage, antes do Response, em try/catch, sem reatribuir a resposta', () => {
    const src = readFileSync('supabase/functions/kinu-ai/index.ts', 'utf8');
    const iMsg = src.indexOf('const assistantMessage =');
    const iHook = src.indexOf('M37 — guarda de nomes em MODO SOMBRA');
    const iResp = src.indexOf('JSON.stringify({ \n        message: assistantMessage');
    expect(iMsg).toBeGreaterThan(0);
    expect(iHook).toBeGreaterThan(iMsg);
    expect(iResp === -1 || iHook < iResp).toBe(true);
    const hook = src.slice(iHook, iHook + 1600);
    expect(hook).toMatch(/try \{[\s\S]*\} catch \(_guardErr\)/);
    expect(hook).not.toMatch(/assistantMessage\s*=[^=]/);
    expect(hook).toContain('recordGuard("error")');
  });

  it('prompt: linha 35 e regra de veracidade com o reforço, na ordem', () => {
    const src = readFileSync('supabase/functions/kinu-ai/index.ts', 'utf8');
    expect(src).toContain('(o que fazer, evitar, comer) — só com fonte (catálogo, contexto ou ferramenta); sem fonte, diga que não tem');
    const a = src.indexOf('Sem fonte, diga que não tem essa informação.');
    const b = src.indexOf("também quebra esta regra.");
    const c = src.indexOf('Quebrar esta regra destrói');
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(a);
    expect(c).toBeGreaterThan(b);
  });
});
