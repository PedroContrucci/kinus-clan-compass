/* eslint-disable @typescript-eslint/no-explicit-any */
// M36b — o agente conhece a viagem em curso e escolhe o painel. Caminho real: KinuAIProvider → sendMessage (invoke simulado) → tela.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, cleanup } from '@testing-library/react';
import { format, differenceInDays, addDays } from 'date-fns';
import { ptBR } from 'date-fns/locale';
const sb = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: sb.invoke }, auth: { getSession: async () => ({ data: { session: null } }) } } }));
vi.mock('@/lib/kinuAuthHeader', () => ({ kinuAuthHeaders: async () => ({}) }));
vi.mock('@/lib/kinuEvents', () => ({ trackEvent: () => {} }));
vi.mock('@/lib/onboarding', () => ({ readCachedPrefs: () => ({}), fetchOnboardingPrefs: async () => ({}) }));
vi.mock('@/components/cla/ClaSuggestHost', () => ({ openClaSuggest: () => {} }));
import { KinuAIProvider, useKinuAI, fraseDeLigacaoValida } from '@/contexts/KinuAIContext';
import { KinuAIMessage } from '@/components/ai/KinuAIMessage';
import { tripContextFromTrip } from '@/lib/tripContext';
import { buildDraftTrip } from '@/lib/createTrip';
import { addTrip, clearTrips, type StoredTrip } from '@/lib/tripStore';
import { VISOES } from '@/lib/visoes';

type Any = any;
const mk = async (id = 'lis', extra: Record<string, unknown> = {}) => addTrip({ ...(await buildDraftTrip({
  originCity: 'São Paulo', originAirportCode: 'GRU', destinationCity: 'Lisboa', destinationAirportCode: 'LIS',
  departureDate: new Date(2027, 0, 10, 12), returnDate: new Date(2027, 0, 15, 12),
  adults: 2, children: [], infants: 0, budgetTier: 'comfort', travelStyle: 'comfort', budgetAmount: 25000,
  travelInterests: [], priorities: [],
} as never)), id, status: 'active', ...extra } as StoredTrip);

// Cópia fiel do que Viagens.tsx montava inline antes da M36b (referência da paridade).
const telaAntiga = (selectedTrip: Any, activeTab: string, agora: Date) => ({
        destination: selectedTrip.destination,
        country: selectedTrip.country,
        startDate: selectedTrip.startDate,
        endDate: selectedTrip.endDate,
        budget: selectedTrip.budget,
        budgetUsed: selectedTrip.finances?.confirmed || 0,
        travelStyle: selectedTrip.budgetType,
        travelers: selectedTrip.travelers,
        activities: selectedTrip.days?.flatMap(d => d.activities.map(a => a.name)).slice(0, 10) || [],
        daysUntilTrip: selectedTrip.startDate ? differenceInDays(new Date(selectedTrip.startDate), agora) : undefined,
        hotelName: selectedTrip.accommodation?.name,
        hotelNeighborhood: selectedTrip.accommodation?.neighborhood,
        jetLagSeverity: (selectedTrip as any).jetLagSeverity,
        checklistProgress: Math.round(((selectedTrip.checklist || []).filter(i => i.checked).length / Math.max(1, (selectedTrip.checklist || []).length)) * 100),
        confirmedActivities: selectedTrip.days?.reduce((s, d) => s + d.activities.filter(a => a.status === 'confirmed').length, 0) || 0,
        totalActivities: selectedTrip.days?.reduce((s, d) => s + d.activities.length, 0) || 0,
        flightConfirmed: selectedTrip.flights?.outbound?.status === 'confirmed',
        hotelConfirmed: selectedTrip.accommodation?.status === 'confirmed',
        interests: (selectedTrip as any).travelInterests,
        flightDuration: selectedTrip.flights?.outbound?.duration,
        tripId: selectedTrip.id,
        // Cru, para o modo DURANTE montar o plano de hoje (horário, status, bairro, coord).
        itineraryActivities: (selectedTrip.days || []).slice(0, 12).map((d) => ({
          day: d.day,
          date: d.date || '',
          activities: (d.activities || []).slice(0, 20).map((a) => ({
            id: a.id,
            time: a.time,
            name: a.name,
            category: a.category,
            status: a.status,
            neighborhood: (a as { neighborhood?: string }).neighborhood,
          })),
        })),
        itineraryDays: (selectedTrip.days || []).slice(0, 12).map((d) => ({
          day: d.day,
          date: selectedTrip.startDate
            ? format(addDays(new Date(selectedTrip.startDate), d.day - 1), "dd/MM (EEEE)", { locale: ptBR }).replace("-feira", "")
            : d.date || '',
          items: (d.activities || []).slice(0, 8).map((a) => `${a.time || ''} ${a.name || ''}`.trim()),
        })),
        activeTab,
});

const ref: { k: ReturnType<typeof useKinuAI> | null } = { k: null };
const Host = () => {
  const k = useKinuAI(); ref.k = k;
  return <div>{k.messages.map((m) => <KinuAIMessage key={m.id} message={m} />)}</div>;
};
const abrir = () => render(<KinuAIProvider><Host /></KinuAIProvider>);
const em = (d: number, h = 7) => vi.setSystemTime(new Date(2027, 0, d, h));
const tela = () => document.body.textContent ?? '';
const corpo = () => sb.invoke.mock.calls.at(-1)![1].body;
const resp = (message: string, proposedActions: Any[] = []) => sb.invoke.mockResolvedValue({ data: { message, proposedActions }, error: null });
const enviar = async (t: string) => { vi.setSystemTime(new Date(Date.now() + 5000)); await act(async () => { await ref.k!.sendMessage(t); }); };

beforeEach(() => { localStorage.clear(); clearTrips(); sb.invoke.mockReset(); resp('ok'); vi.useFakeTimers({ toFake: ['Date'] }); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('M36b — contexto sem tela aberta', () => {
  it('paridade: tripContextFromTrip == o que a tela montava (mesma viagem, mesma aba)', async () => {
    em(13); const t = await mk() as Any; const agora = new Date();
    for (const aba of ['painel', 'roteiro', 'financeiro']) {
      expect(tripContextFromTrip(t, aba, agora)).toEqual(telaAntiga(t, aba, agora));
    }
  });
  it('a. /assistente, viagem em curso, sem tela: corpo leva roteiro, plano de hoje, catálogo e activeTripId', async () => {
    em(13); await mk(); abrir();
    await enviar('o que faço agora?');
    const b = corpo();
    expect(b.context.tripId).toBe('lis'); expect(b.context.tripPhase).toBe('durante');
    expect(b.context.todayPlan.length).toBeGreaterThan(0);
    expect(b.itineraryDays.length).toBeGreaterThan(0); expect(b.curatedCatalog?.city).toBe('Lisboa');
    expect(b.account.activeTripId).toBe('lis');
    console.log('M36B-a bytes:', JSON.stringify(b).length);
  });
  it('a2. viagem escolhida no chip (fora das datas): mesmo contexto, fase antes', async () => {
    em(5); await mk(); abrir();
    await act(async () => { ref.k!.chooseTrip('lis'); });
    await enviar('quando eu viajo?');
    const b = corpo();
    expect(b.context.tripId).toBe('lis'); expect(b.context.tripPhase).toBe('antes');
    expect(b.itineraryDays.length).toBeGreaterThan(0); expect(b.account.activeTripId).toBe('lis');
  });
  it('a3. pergunta geral ("none") e nenhuma em curso: sem contexto de viagem', async () => {
    em(20); await mk(); abrir(); await enviar('oi');
    expect(corpo().context).toBeNull();
    await act(async () => { ref.k!.chooseTrip('none'); }); await enviar('oi');
    expect(corpo().context).toBeNull();
  });
});

describe('M36b — mostrar_painel', () => {
  it('b. hoje: frase limpa em balão antes; texto da máquina, "consultei: hoje" e painel como o atalho', async () => {
    em(13); await mk(); abrir();
    resp('Olha o seu dia aqui.', [{ type: 'mostrar_painel', params: { visao: 'hoje' } }]);
    await enviar('o que faço agora?');
    const m = ref.k!.messages;
    expect(m.map((x) => x.content)[1]).toBe('Olha o seu dia aqui.');
    const maquina = m.at(-1)!;
    expect(maquina.painel?.visao).toBe('hoje');
    expect(maquina.content).toBe(VISOES.hoje.texto(VISOES.hoje.ler(await import('@/lib/tripStore').then((x) => x.getTrip('lis')) as Any, {}, new Date()) as never));
    expect(tela()).toContain('consultei: hoje'); expect(screen.getAllByTestId('hoje-item').length).toBeGreaterThan(0);
    expect(m.some((x) => x.proposedActions?.length)).toBe(false);
  });
  it('c. voo: texto da máquina e "consultei: voo"', async () => {
    em(13); await mk(); abrir();
    resp('', [{ type: 'mostrar_painel', params: { visao: 'voo' } }]);
    await enviar('como está meu voo?');
    expect(ref.k!.messages.at(-1)!.painel?.visao).toBe('voo');
    expect(tela()).toContain('consultei: voo');
    expect(ref.k!.messages).toHaveLength(2); // pergunta + painel, nenhum balão extra
  });
  it('d. frase com "R$ 500", com dígito ou longa → descartada; limpa e curta → mantida', async () => {
    em(13); await mk(); abrir();
    for (const f of ['Custa R$ 500 hoje.', 'Tem 3 paradas hoje.', 'x'.repeat(141)]) {
      const antes = ref.k!.messages.length;
      resp(f, [{ type: 'mostrar_painel', params: { visao: 'hoje' } }]);
      await enviar('e agora?');
      expect(ref.k!.messages.length - antes).toBe(2); // pergunta + painel
      expect(tela()).not.toContain(f);
    }
    resp('Segue o seu dia.', [{ type: 'mostrar_painel', params: { visao: 'hoje' } }]);
    await enviar('e agora?'); expect(tela()).toContain('Segue o seu dia.');
    expect(fraseDeLigacaoValida('x'.repeat(140))).toBe(true);
  });
  it('d2. a guarda não perde a outra ação do modelo', async () => {
    em(13); await mk(); abrir();
    resp('Troquei.', [{ type: 'mostrar_painel', params: { visao: 'hoje' } }, { type: 'trocar_atividade', params: { dia: 4 } }]);
    await enviar('troca e mostra');
    expect(ref.k!.messages.some((x) => x.proposedActions?.[0]?.type === 'trocar_atividade')).toBe(true);
  });
  it('e. visão desconhecida: nada quebra, mensagem de texto normal, sem painel', async () => {
    em(13); await mk(); abrir();
    resp('Posso ajudar com isso.', [{ type: 'mostrar_painel', params: { visao: 'hotel' } }]);
    await enviar('e o hotel?');
    const ult = ref.k!.messages.at(-1)!;
    expect(ult.content).toBe('Posso ajudar com isso.'); expect(ult.painel).toBeUndefined();
    resp('', [{ type: 'mostrar_painel', params: {} }]);
    await enviar('?'); expect(tela()).toContain('Posso ajudar com isso.');
  });
});
