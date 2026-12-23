/* eslint-disable @typescript-eslint/no-explicit-any */
// M36e — hora atual no pedido, reforços de prompt (texto de index.ts) e fila de atalhos por fase.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, act, cleanup } from '@testing-library/react';
import { readFileSync } from 'node:fs';
const sb = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: sb.invoke } } }));
vi.mock('@/lib/kinuAuthHeader', () => ({ kinuAuthHeaders: async () => ({}) }));
vi.mock('@/lib/kinuEvents', () => ({ trackEvent: () => {} }));
vi.mock('@/lib/onboarding', () => ({ readCachedPrefs: () => ({}), fetchOnboardingPrefs: async () => ({}) }));
vi.mock('@/components/cla/ClaSuggestHost', () => ({ openClaSuggest: () => {} }));
import { KinuAIProvider, useKinuAI } from '@/contexts/KinuAIContext';
import { KinuQuickActions } from '@/components/ai/KinuQuickActions';
import { buildDraftTrip } from '@/lib/createTrip';
import { addTrip, clearTrips, type StoredTrip } from '@/lib/tripStore';

const mk = async (id: string, city: string, code: string, ida: Date, volta: Date, extra: any = {}) =>
  addTrip({ ...(await buildDraftTrip({ originCity: 'São Paulo', originAirportCode: 'GRU', destinationCity: city, destinationAirportCode: code,
    departureDate: ida, returnDate: volta, adults: 2, children: [], infants: 0, budgetTier: 'comfort', travelStyle: 'comfort', budgetAmount: 12000,
    travelInterests: [], priorities: [] } as never)), id, ...extra } as StoredTrip);
const rio = () => mk('rio', 'Rio de Janeiro', 'GIG', new Date(2026, 11, 4, 12), new Date(2026, 11, 7, 12), { status: 'active' });
const lis = () => mk('lis', 'Lisboa', 'LIS', new Date(2027, 0, 10, 12), new Date(2027, 0, 15, 12), { status: 'draft' });
const ref: any = {};
const Host = () => { ref.k = useKinuAI(); return <KinuQuickActions />; };
const fila = () => [...document.querySelectorAll('button')].map((b) => b.textContent!.replace(/^\p{Extended_Pictographic}️?/u, ''));
const em = (d: number, h = 10, m = 7) => vi.setSystemTime(new Date(2026, 11, d, h, m));

beforeEach(() => { localStorage.clear(); clearTrips(); sb.invoke.mockReset(); sb.invoke.mockResolvedValue({ data: { message: 'ok', proposedActions: [] }, error: null }); vi.useFakeTimers({ toFake: ['Date'] }); em(7); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('hora no pedido', () => {
  it('o corpo leva todayTime HH:MM do aparelho com a viagem em curso', async () => {
    await rio(); render(<KinuAIProvider><Host /></KinuAIProvider>);
    await act(async () => { await ref.k.sendMessage('dica de almoço'); });
    const b = sb.invoke.mock.calls.at(-1)![1].body;
    expect(b.context.tripPhase).toBe('durante'); expect(b.context.todayTime).toBe('10:07'); expect(b.context.todayDate).toBe('2026-12-07');
  });
});

describe('index.ts (texto)', () => {
  const src = readFileSync('supabase/functions/kinu-ai/index.ts', 'utf8');
  it('hora: validação estrita, linha do contexto e regra', () => {
    const re = new RegExp(src.match(/const todayTimeRaw[^\n]*\n\s*const todayTime = (\/.*?\/)\.test/)![1].slice(1, -1));
    for (const ok of ['00:00', '10:07', '23:59']) expect(re.test(ok)).toBe(true);
    for (const ruim of ['99:99', '24:00', '10:60', '1:07', '10:7', '']) expect(re.test(ruim)).toBe(false);
    expect(src).toContain("`, agora ${todayTime}`");
    expect(src).toContain("HORA: com 'agora HH:MM' no contexto, o próximo item de hoje é o primeiro com horário DEPOIS de agora; não apresente como próximo passo um item cujo horário já passou.");
    expect(src).not.toContain('diga se já passou');
  });
  it('integridade: reforço dentro da regra de veracidade, que não saiu do lugar', () => {
    const ref = 'Vale para QUALQUER lugar específico (aeroporto, estação, hotel, bairro, loja): só cite nome próprio que esteja no catálogo, no <trip_context> ou em resultado de ferramenta; e não afirme o que existe lá, o que servem, se é bom ou se está aberto sem uma dessas fontes. Sem fonte, diga que não tem essa informação. Dizer que não tem a informação e, em seguida, dar a informação de memória (\'mas te dou dicas práticas\') também quebra esta regra. Quebrar esta regra destrói a confiança no produto.';
    expect(src).toContain(ref);
    const v = src.indexOf('REGRA ABSOLUTA DE VERACIDADE'); const r = src.indexOf(ref);
    expect(v).toBeGreaterThan(0); expect(r).toBeGreaterThan(v); expect(r - v).toBeLessThan(2000);
    expect(src.indexOf('MODO DURANTE')).toBeGreaterThan(r);
  });
  it('ferramenta e regra 18', () => {
    const t = src.slice(src.indexOf('name: "mostrar_painel"'));
    expect(t).toContain('enum: ["hoje", "voo", "orcamento", "dia"]');
    expect(t).toContain('dia: { type: "integer", minimum: 1');
    expect(t).toContain('quando: { type: "string", enum: ["amanha", "ontem"]');
    const r18 = src.slice(src.indexOf('18. PAINÉIS'), src.indexOf('const KINU_TOOLS'));
    expect(r18).toContain('SITUAÇÃO do dinheiro'); expect(r18).toContain('NÃO usa painel');
    expect(r18).toContain('"dia" e "orcamento" valem em qualquer fase'); expect(r18).toContain('"hoje" segue só em DURANTE');
  });
});

describe('fila de atalhos', () => {
  it('em curso sem tela: atalhos da viagem, da fase e chips de viagem; sem "Planejar viagem"/"Destino barato"', async () => {
    await rio(); await lis(); render(<KinuAIProvider><Host /></KinuAIProvider>);
    const f = fila();
    expect(f.slice(0, 4)).toEqual(['Meu dia de hoje', 'Meu voo', 'Meu orçamento', 'Minha preparação']); // M42a: quarto atalho
    expect(f.slice(4, 10)).toEqual(['O que fazer agora?', 'Choveu — e agora?', 'Perto de mim', 'Indicar este lugar', 'Ajusta o resto do dia', 'Emergência']);
    expect(f.slice(10)).toEqual(['Rio de Janeiro 04–07/dez', 'Lisboa (rascunho)', 'Pergunta geral']);
    expect(f).not.toContain('Planejar viagem'); expect(f).not.toContain('Destino barato');
  });
  it('escolhida no chip: atalhos da viagem + fase dela, sem chips de escolha', async () => {
    await lis(); render(<KinuAIProvider><Host /></KinuAIProvider>);
    await act(async () => { ref.k.chooseTrip('lis'); });
    const f = fila();
    expect(f.slice(0, 2)).toEqual(['Meu voo', 'Meu orçamento']); expect(f).toContain('Dicas locais');
    expect(f).not.toContain('Pergunta geral'); expect(f).not.toContain('Planejar viagem');
  });
  it('sem viagem: a fila de quem não tem viagem; com viagens fora de curso: chips (lista fresca, sem abrir o chat)', async () => {
    render(<KinuAIProvider><Host /></KinuAIProvider>);
    expect(fila()).toEqual(['Planejar viagem', 'Destino barato', 'Dicas gerais']);
    cleanup(); await lis(); em(7);
    render(<KinuAIProvider><Host /></KinuAIProvider>);
    // M43c: com UMA viagem na conta os atalhos já falam dela, sem escolha; os chips de escolha continuam depois.
    expect(fila().slice(0, 3)).toEqual(['Meu voo', 'Meu orçamento', 'Minha preparação']);
    expect(fila().slice(-2)).toEqual(['Lisboa (rascunho)', 'Pergunta geral']);
  });
  it('fase pela mesma função: primeiro dia, último dia = durante; dia seguinte ao fim = não', async () => {
    await rio();
    for (const [d, h, durante] of [[4, 8, true], [7, 22, true], [8, 10, false], [3, 10, false]] as const) {
      em(d, h, 0); const r = render(<KinuAIProvider><Host /></KinuAIProvider>);
      expect(fila().includes('O que fazer agora?')).toBe(durante); r.unmount();
    }
  });
  it('tela aberta (clássica): a fase também sai da mesma função', async () => {
    await rio();
    const Aberta = () => { const k = useKinuAI(); ref.k = k; return <KinuQuickActions />; };
    render(<KinuAIProvider><Aberta /></KinuAIProvider>);
    await act(async () => { ref.k.setTripContext({ tripId: 'rio', destination: 'Rio de Janeiro', startDate: '2026-12-04', endDate: '2026-12-07' }); });
    const f = fila(); expect(f).toContain('O que fazer agora?'); expect(f).not.toContain('Pergunta geral');
  });
});
