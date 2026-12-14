// M40b-1 — trava de origem: só entra na viagem importada o que está escrito no texto do usuário.
// Cargas e textos REAIS da bateria de 14/12/2026 (src/test/fixtures/m40b): o que o agente de produção enviou
// antes e depois da M40a, e o texto que foi colado.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { render, act, waitFor } from '@testing-library/react';
import { useEffect } from 'react';
import { buildAgentImport, importCardLines, linhaForaDoTexto, normalizeImportDays, travaDeOrigem, type ImportAgentParams } from '@/lib/importAgent';
import { estaNoTexto, indexarTexto, palavrasDoDestino, textoDoUsuario } from '@/lib/importOrigem';
import { contarAlternativas, opcoesImportadasOf } from '@/lib/importAlternativas';
import { clearTrips, listTrips } from '@/lib/tripStore';

const sb = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: sb.invoke } } }));
vi.mock('@/lib/kinuAuthHeader', () => ({ kinuAuthHeaders: async () => ({}) }));
vi.mock('@/lib/kinuEvents', () => ({ trackEvent: () => {} }));
vi.mock('@/lib/onboarding', () => ({ readCachedPrefs: () => ({ home_city: 'São Paulo' }), fetchOnboardingPrefs: async () => ({}) }));

const { KinuAIProvider, useKinuAI } = await import('@/contexts/KinuAIContext');

const F = 'src/test/fixtures/m40b/';
const carga = (nome: string) => JSON.parse(readFileSync(`${F}${nome}.carga.json`, 'utf8')) as ImportAgentParams;
const texto = (nome: string) => readFileSync(`${F}${nome}.texto.txt`, 'utf8');
const trava = (c: string, t: string) => { const p = carga(c); return travaDeOrigem(normalizeImportDays(p.dias).days, texto(t), p.destino); };
const noRoute = async () => null;
const nomes = (days: { itens: { nome: string }[] }[]) => days.flatMap((d) => d.itens.map((i) => i.nome));

describe('M40b-1 — a trava nas cargas reais de 14/12', () => {
  it('1. Gemini depois da M40a: pega os 5 acrescentados (3 opções, 1 alternativa, 1 item) e mais nada', () => {
    const r = trava('b3-gemini-depois', 'b3-gemini');
    expect(r.ativa).toBe(true);
    expect(r.fora).toEqual([
      { dia: 2, nome: 'ZeroZero (Parque das Nações)', tipo: 'opcao' },
      { dia: 2, nome: 'Submerso (Oceanário)', tipo: 'opcao' },
      { dia: 2, nome: 'Senhor Peixe', tipo: 'opcao' },
      { dia: 4, nome: 'Time Out Market (Mercado da Ribeira)', tipo: 'alternativa' },
      { dia: 5, nome: 'Confeitaria Nacional (1829)', tipo: 'item' },
    ]);
    expect(nomes(r.days)).toHaveLength(13);
    expect(r.days.some((d) => d.opcoes?.length)).toBe(false);
    expect(r.days.flatMap((d) => d.itens).some((i) => i.alternativas?.length)).toBe(false);
    // o Time Out Market do dia 1 é do usuário e fica
    expect(r.days[0].itens.map((i) => i.nome)).toContain('Time Out Market (Mercado da Ribeira)');
  });

  it('2. LIMITE CONHECIDO: a alternativa em prosa que o agente firma (Ramiro, Honorato do dia 4) passa — o nome está no texto', () => {
    const r = trava('b3-gemini-depois', 'b3-gemini');
    expect(r.days[1].itens.map((i) => i.nome)).toContain('Cervejaria Ramiro');
    expect(r.days[3].itens.map((i) => i.nome)).toContain('Honorato');
  });

  it('3. Gemini da manhã: o "Pastéis de Belém" repetido no dia 5 sai; o do dia 3 fica', () => {
    const r = trava('b3-gemini-antes', 'b3-gemini');
    expect(r.fora).toEqual([{ dia: 5, nome: 'Pastéis de Belém', tipo: 'item' }]);
    expect(r.days[2].itens.map((i) => i.nome)).toContain('Pastéis de Belém');
    expect(r.days[4].itens).toEqual([]);
  });

  it.each([
    ['b1-lisboa', 'b1-lisboa', 13],
    ['b2-lisboa-formatos', 'b2-lisboa-formatos', 13],
    ['b4-rio-antes', 'b4-rio', 19],
    ['b4-rio-depois', 'b4-rio', 13],
  ])('4. sem falso alarme: %s não perde nada', (c, t, n) => {
    const p = carga(c);
    const antes = normalizeImportDays(p.dias).days;
    const r = travaDeOrigem(antes, texto(t), p.destino);
    expect(r.ativa).toBe(true);
    expect(r.fora).toEqual([]);
    expect(r.days).toEqual(antes);
    expect(nomes(r.days)).toHaveLength(n);
  });

  it('5. Rio depois da M40a: as 6 alternativas do usuário continuam guardadas', () => {
    const r = trava('b4-rio-depois', 'b4-rio');
    const alts = r.days.flatMap((d) => [...d.itens.flatMap((i) => i.alternativas ?? []), ...(d.opcoes ?? []).map((o) => o.nome)]);
    expect(alts).toEqual(['Bar Lagoa', 'Parque Lage', 'Bráz Pizzaria', 'AquaRio', 'Capricciosa', 'MAR — Museu de Arte do Rio']);
  });
});

describe('M40b-1 — prudência', () => {
  const p = carga('b3-gemini-depois');
  const dias = normalizeImportDays(p.dias).days;

  it('6. sem texto, ou com texto curto, a trava não age', () => {
    for (const t of [undefined, null, 42, '', 'importa o roteiro acima']) {
      const r = travaDeOrigem(dias, t, p.destino);
      expect(r.ativa).toBe(false);
      expect(r.days).toBe(dias);
      expect(r.fora).toEqual([]);
    }
  });

  it('7. texto que não é a origem (barraria itens demais): a trava se desliga e não barra nada', () => {
    const r = travaDeOrigem(dias, texto('b4-rio'), p.destino);
    expect(r.ativa).toBe(false);
    expect(r.days).toBe(dias);
  });

  it('8. item que o agente mudou de dia fica: o lugar é do usuário', () => {
    const movido = dias.map((d) => d.dia === 3
      ? { ...d, itens: d.itens.filter((i) => i.nome !== 'Torre de Belém') }
      : d.dia === 4 ? { ...d, itens: [...d.itens, { nome: 'Torre de Belém', tipo: 'passeio' as const, hora: '17:40' }] } : d);
    const r = travaDeOrigem(movido, texto('b3-gemini'), p.destino);
    expect(r.days[3].itens.map((i) => i.nome)).toContain('Torre de Belém');
    expect(r.fora.some((f) => f.nome === 'Torre de Belém')).toBe(false);
  });

  it('9. texto sem "Dia N": vale o texto inteiro — pega quem não aparece em lugar nenhum', () => {
    const semDias = texto('b3-gemini').replace(/^Dia \d+ — /gm, '');
    expect(indexarTexto(semDias).repartido).toBe(false);
    const r = travaDeOrigem(dias, semDias, p.destino);
    expect(r.fora.map((f) => f.nome)).toEqual(['ZeroZero (Parque das Nações)', 'Submerso (Oceanário)', 'Senhor Peixe', 'Confeitaria Nacional (1829)']);
  });

  it('10. cabeçalhos de dia: aceita markdown, caixa alta e "Day"; não confunde data nem "2 adultos"', () => {
    const idx = indexarTexto('Viagem para 2 adultos\nDia 11/01 saímos\n**Dia 1** – chegada\nCastelo de São Jorge e mais um pouco\n## Dia 2\nOceanário de Lisboa\nDIA 3 — Belém\nTorre de Belém\nDay 4: Sintra\nPalácio da Pena');
    expect([...idx.dias.keys()]).toEqual([1, 2, 3, 4]);
    expect(idx.dias.get(1)!.words.has('castelo')).toBe(true);
    expect(idx.dias.get(1)!.words.has('oceanario')).toBe(false);
    expect(indexarTexto('Dia 3 — só um dia marcado, sem o primeiro, texto longo o bastante').repartido).toBe(false);
  });

  it('11. nomes: acento e ligadura não importam; parêntese conta para item e não para alternativa; palavra do destino não é evidência', () => {
    const alvo = indexarTexto('subimos de bondinho, depois Sacre Coeur e um chope no Bar do Ze em Lisboa').todo;
    expect(estaNoTexto(['Sacré-Cœur'], alvo)).toBe(true);
    expect(estaNoTexto(['Pão de Açúcar (bondinho)'], alvo, new Set(), true)).toBe(true);
    expect(estaNoTexto(['Pão de Açúcar (bondinho)'], alvo, new Set(), false)).toBe(false);
    expect(estaNoTexto(['Bar do Zé'], alvo)).toBe(true);
    expect(estaNoTexto(['Bar do Tom'], alvo)).toBe(false);
    expect(estaNoTexto(['Oceanário de Lisboa'], alvo, palavrasDoDestino('Lisboa'))).toBe(false);
    expect(estaNoTexto(['Oceanário de Lisboa'], alvo)).toBe(true); // sem a lista do destino, "lisboa" enganaria
  });
});

describe('M40b-1 — cartão e viagem', () => {
  it('12. cartão do Gemini: 13 itens, a linha do que ficou de fora, e nenhuma "alternativa guardada" falsa', () => {
    const { lines } = importCardLines({ ...carga('b3-gemini-depois'), texto_origem: texto('b3-gemini') });
    expect(lines[1]).toMatch(/^5 dias · 13 itens · /);
    expect(lines).toContain('5 lugares que não estão no seu texto ficaram de fora: ZeroZero (Parque das Nações), Submerso (Oceanário), Senhor Peixe, Time Out Market (Mercado da Ribeira) e mais 1');
    expect(lines.some((l) => /alternativas? guardadas?/.test(l))).toBe(false);
    // sem o texto, o cartão é o de antes (14 itens, 4 "alternativas")
    const semTexto = importCardLines(carga('b3-gemini-depois')).lines;
    expect(semTexto[1]).toMatch(/^5 dias · 14 itens · /);
    expect(semTexto).toContain('4 alternativas guardadas · fora do orçamento');
  });

  it('13. frase do cartão: singular, plural e "e mais N"', () => {
    expect(linhaForaDoTexto([])).toBeNull();
    expect(linhaForaDoTexto([{ dia: 5, nome: 'Pastéis de Belém', tipo: 'item' }])).toBe('1 lugar que não está no seu texto ficou de fora: Pastéis de Belém');
    expect(linhaForaDoTexto([{ dia: 1, nome: 'A', tipo: 'item' }, { dia: 1, nome: 'B', tipo: 'opcao' }])).toBe('2 lugares que não estão no seu texto ficaram de fora: A, B');
  });

  it('14. viagem do Gemini com a trava: sem o café inventado, sem opções do agente, R$ 120 a menos', async () => {
    const com = await buildAgentImport({ ...carga('b3-gemini-depois'), texto_origem: texto('b3-gemini') }, 'São Paulo', { routeLookup: noRoute });
    const sem = await buildAgentImport(carga('b3-gemini-depois'), 'São Paulo', { routeLookup: noRoute });
    if (!com.ok || !sem.ok) throw new Error('importação falhou');
    const acts = (t: { days: { activities: { name: string }[] }[] }) => t.days.flatMap((d) => d.activities.map((a) => a.name));
    expect(acts(sem.trip).some((n) => n.startsWith('Confeitaria Nacional'))).toBe(true);
    expect(acts(com.trip).some((n) => n.startsWith('Confeitaria Nacional'))).toBe(false);
    expect(com.resumo.itens).toBe(13);
    expect(com.foraDoTexto).toHaveLength(5);
    expect(sem.foraDoTexto).toEqual([]);
    expect(opcoesImportadasOf(com.trip)).toEqual([]);
    expect(contarAlternativas(com.trip)).toBe(0);
    expect(contarAlternativas(sem.trip)).toBe(4);
    const planned = (t: unknown) => Number((t as { finances?: { planned?: number } }).finances?.planned) || 0;
    expect(planned(sem.trip) - planned(com.trip)).toBe(120);
  });
});

describe('M40b-1 — a conversa anexa o texto do usuário', () => {
  type Ctx = ReturnType<typeof useKinuAI>;
  const mount = () => {
    const ref: { current: Ctx | null } = { current: null };
    const Probe = () => { const c = useKinuAI(); useEffect(() => { ref.current = c; }); return null; };
    render(<KinuAIProvider><Probe /></KinuAIProvider>);
    return ref;
  };
  beforeEach(() => { clearTrips(); sb.invoke.mockReset(); });

  it('15. textoDoUsuario: só mensagens do usuário, na ordem, sem repetir a atual, com teto pelo fim', () => {
    const msgs = [{ role: 'user', content: 'roteiro A' }, { role: 'assistant', content: 'Senhor Peixe é ótimo' }, { role: 'user', content: 'datas: 11 a 15' }];
    expect(textoDoUsuario(msgs, 'pode importar')).toBe('roteiro A\n\ndatas: 11 a 15\n\npode importar');
    expect(textoDoUsuario(msgs, 'datas: 11 a 15')).toBe('roteiro A\n\ndatas: 11 a 15');
    expect(textoDoUsuario([{ role: 'user', content: 'x'.repeat(50) }], 'fim', 10)).toBe('xxxxx\n\nfim');
    expect(textoDoUsuario(undefined as never, undefined)).toBe('');
  });

  it('16. roteiro numa mensagem, datas na seguinte: a ação leva o texto das duas e a viagem nasce sem os acrescentados', async () => {
    const ref = mount();
    sb.invoke.mockResolvedValueOnce({ data: { message: 'Quais são as datas?' }, error: null });
    await act(async () => { await ref.current!.sendMessage(texto('b3-gemini')); });
    sb.invoke.mockResolvedValueOnce({ data: { message: 'Vou importar.', proposedActions: [{ type: 'importar_roteiro', params: carga('b3-gemini-depois') }] }, error: null });
    await act(async () => { await ref.current!.sendMessage('De 11 a 15 de janeiro de 2027.'); });

    const msg = ref.current!.messages.find((m) => m.proposedActions)!;
    const params = msg.proposedActions![0].params as ImportAgentParams;
    expect(String(params.texto_origem)).toContain('ou jantar em Ramiro');
    expect(String(params.texto_origem)).toContain('De 11 a 15 de janeiro de 2027.');
    expect(String(params.texto_origem)).not.toContain('Quais são as datas?'); // fala do assistente não é origem
    expect(importCardLines(params).lines.some((l) => l.startsWith('5 lugares que não estão no seu texto ficaram de fora'))).toBe(true);
    // o texto não vai para o modelo: o histórico enviado é role + content
    const history = sb.invoke.mock.calls[1][1].body.history as Record<string, unknown>[];
    expect(history.every((h) => Object.keys(h).sort().join() === 'content,role')).toBe(true);

    await act(async () => { ref.current!.applyProposedAction(msg.id, 0); });
    await waitFor(() => expect(listTrips()).toHaveLength(1));
    const t = listTrips()[0];
    expect(t.days.flatMap((d) => d.activities).some((a) => a.name.startsWith('Confeitaria Nacional'))).toBe(false);
    expect(opcoesImportadasOf(t)).toEqual([]);
  });

  it('17. outras ações não recebem o texto', async () => {
    const ref = mount();
    sb.invoke.mockResolvedValueOnce({ data: { message: 'Abrindo.', proposedActions: [{ type: 'navegar_para', params: { destino: 'planejar' } }] }, error: null });
    await act(async () => { await ref.current!.sendMessage('quero planejar uma viagem com calma para janeiro'); });
    const msg = ref.current!.messages.find((m) => m.proposedActions)!;
    expect('texto_origem' in (msg.proposedActions![0].params as object)).toBe(false);
  });
});
