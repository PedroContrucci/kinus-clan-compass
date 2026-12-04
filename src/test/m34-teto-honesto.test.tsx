// M34 — teto honesto: a faixa do voo encontrado mostra o preço do par que "aplicar" aplica e o efeito no teto.
// Caminho real: criar_viagem (composta) → store → DraftCockpit renderizado → texto. Cotação simulada com os números
// de Lisboa de 04/12/2026; nenhuma chamada à produção.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, waitFor, cleanup, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

const sb = vi.hoisted(() => ({ invoke: vi.fn(), events: [] as Array<[string, Record<string, unknown>]>, toastErrors: [] as unknown[], offers: (_origin: string): unknown[] => [] }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: sb.invoke } } }));
vi.mock('@/lib/kinuAuthHeader', () => ({ kinuAuthHeaders: async () => ({ 'x-kinu-test': '1' }) }));
vi.mock('@/lib/kinuEvents', () => ({ trackEvent: (n: string, p: Record<string, unknown>) => { sb.events.push([n, p]); } }));
vi.mock('@/lib/onboarding', () => ({ readCachedPrefs: () => ({ home_city: 'São Paulo' }), fetchOnboardingPrefs: async () => ({}) }));
vi.mock('sonner', () => ({ toast: new Proxy(() => {}, { get: (_t, p) => (p === 'error' ? (...a: unknown[]) => { sb.toastErrors.push(a); } : () => {}) }) }));
vi.mock('@/integrations/kinu-beta/client', () => ({
  kinuBeta: { from: () => ({ insert: async () => ({ data: null, error: { code: '42501', message: 'denied' } }) }), auth: { getSession: async () => ({ data: { session: null }, error: null }) } },
}));
vi.mock('@/hooks/useFlightSearch', () => ({
  useFlightSearch: (...a: unknown[]) => ({ isSuccess: a[4] === true, isError: false, isLoading: false, data: a[4] === true ? sb.offers(a[0] as string) : [] }),
  useFlexibleFlightSearch: () => ({ isSuccess: false, isError: false, isLoading: false, data: [] }),
}));
import { planFromAgent } from '@/lib/destinationPicker';
import { clearTrips, listTrips, type StoredTrip } from '@/lib/tripStore';
import { DraftCockpit } from '@/components/cockpit/DraftCockpit';
import { analysisSummary } from '@/lib/cockpitLines';
import { planBreakdown } from '@/lib/planTotals';
import { pendingFlightQuote } from '@/lib/flightRanking';
import type { ReferenceOffer } from '@/lib/flightModel';

const { KinuAIProvider, useKinuAI } = await import('@/contexts/KinuAIContext');

const MAAT = 'MAAT — Museu de Arte, Arquitetura e Tecnologia';
type Fx = Record<string, string[]>;
const RIO: Fx = {
  '2027-01-18': ['11:00 Praia de Copacabana', '13:00 Cervantes', '19:00 Boteco Belmonte'],
  '2027-01-19': ['08:00 Cafeína', '09:00 Cristo Redentor (Corcovado)', '12:30 Sobrenatural', '15:00 Mirante Dona Marta', '17:30 Armazém São Thiago (Bar do Gomez)', '20:00 Bar do Mineiro'],
  '2027-01-20': ['08:00 Talho Capixaba', '09:30 Praia do Leblon (Posto 12 e Baixo Bebê)', '12:30 Bibi Sucos', '14:30 Lagoa Rodrigo de Freitas (pedalinho e quiosques)', '17:00 Pedra do Arpoador ao pôr do sol', '19:30 Garota de Ipanema'],
  '2027-01-21': ['08:00 Empório Jardim', '09:30 Jardim Botânico', '12:30 Braseiro da Gávea', '15:00 Pão de Açúcar (bondinho)', '18:00 Mureta da Urca', '20:00 Bar Urca (salão)'],
  '2027-01-22': ['08:00 The Slow Bakery', '09:30 Forte de Copacabana'],
};
const LIS: Fx = {
  '2027-01-11': ['11:00 Confeitaria Nacional (1829)', '12:30 Time Out Market (Mercado da Ribeira)', '15:00 Baixa, Chiado e Praça do Comércio', '19:00 A Ginjinha (Largo de São Domingos)', '19:30 Bonjardim (Rei dos Frangos)'],
  '2027-01-12': ['08:30 Manteigaria', '10:00 Castelo de São Jorge', '12:30 Zé da Mouraria', '14:30 Passeio a pé por Alfama até o Miradouro das Portas do Sol', '16:00 Feira da Ladra', '17:30 Elétrico 28 (Tram histórico)', '19:30 Jantar com Fado ao vivo (Clube de Fado)'],
  '2027-01-13': ['08:00 Pastéis de Belém (café da manhã)', '09:30 Mosteiro dos Jerónimos', '12:00 Casa do Alentejo', '14:00 Torre de Belém', `16:00 ${MAAT}`, '19:00 Taberna da Rua das Flores'],
  '2027-01-14': ['08:30 Copenhagen Coffee Lab (Príncipe Real)', '10:00 Oceanário de Lisboa', '13:00 O Trevo (bifanas)', '14:30 Telecabine do Parque das Nações', '16:00 Pavilhão do Conhecimento', '19:00 Cervejaria Ramiro'],
  '2027-01-15': ['08:00 Fábrica Coffee Roasters', '09:00 Conserveira de Lisboa'],
};
const resposta = (fx: Fx) => ({ ok: true, dias: Object.entries(fx).map(([data, l]) => ({ data, itens: l.map((s) => ({ hora: s.slice(0, 5), nome: s.slice(6) })) })), descartados: [], stop_reason: 'tool_use', usage: {} });

const P_RIO = { destino: 'Rio de Janeiro', data_ida: '2027-01-18', data_volta: '2027-01-22', viajantes: 4, adultos: 2, criancas_idades: [8, 12], origem: 'São Paulo', estilo: 'conforto', orcamento_total: 12000 };
const P_LIS = { destino: 'Lisboa', data_ida: '2027-01-10', data_volta: '2027-01-15', viajantes: 4, adultos: 2, criancas_idades: [8, 12], origem: 'São Paulo', estilo: 'conforto', orcamento_total: 25000 };
const PEDIDO = 'Quero uma viagem em família, com calma de manhã';

type Ctx = ReturnType<typeof useKinuAI>;
const mount = () => {
  const ref: { current: Ctx | null } = { current: null };
  const Probe = () => { const c = useKinuAI(); useEffect(() => { ref.current = c; }); return null; };
  render(<KinuAIProvider><Probe /></KinuAIProvider>);
  return ref;
};
type Compor = (opts: { body: Record<string, unknown>; headers: unknown; timeout?: number; signal?: AbortSignal }) => unknown | Promise<unknown>;
const wire = (params: object, compor: Compor) => sb.invoke.mockImplementation(async (_n: string, opts: { body: Record<string, unknown> }) => (
  opts.body.mode === 'compor' ? compor(opts as never) : { data: { message: 'Montando.', proposedActions: [{ type: 'criar_viagem', params }] }, error: null }));
const ok = (fx: Fx): Compor => () => ({ data: resposta(fx), error: null });

async function criar(params: object, compor: Compor, msg = PEDIDO) {
  wire(params, compor);
  const ref = mount();
  await act(async () => { await ref.current!.sendMessage(msg); });
  const m = ref.current!.messages.find((x) => x.proposedActions)!;
  await act(async () => { ref.current!.applyProposedAction(m.id, 0); });
  await waitFor(() => expect(listTrips()).toHaveLength(1), { timeout: 20000 });
  return { ref, trip: listTrips()[0] as StoredTrip & Record<string, any> }; // eslint-disable-line @typescript-eslint/no-explicit-any
}

beforeEach(() => { localStorage.clear(); clearTrips(); sb.invoke.mockReset(); sb.events.length = 0; sb.toastErrors.length = 0; });
afterEach(() => { cleanup(); vi.useRealTimers(); });

const brl = (n: number) => `R$ ${Math.round(n).toLocaleString('pt-BR')}`;
const offer = (id: string, airline: string, from: string, to: string, date: string, dep: string, arrDate: string, arr: string, min: number, price: number, isDirect: boolean): ReferenceOffer => ({
  id, airline, route: `${from} → ${to}`, isDirect, connectionCities: isDirect ? [] : ['MAD'], duration: '', durationMinutes: min, price,
  departureTime: dep, arrivalTime: arr, departureAirport: from, arrivalAirport: to,
  segments: [{ departure: { iataCode: from, at: `${date}T${dep}:00` }, arrival: { iataCode: to, at: `${arrDate}T${arr}:00` } }],
});
const GOL = offer('o1', 'GOL', 'GRU', 'LIS', '2027-01-10', '18:10', '2027-01-11', '07:55', 645, 3963, false);
const LATAM = offer('r1', 'LATAM', 'LIS', 'GRU', '2027-01-15', '08:50', '2027-01-15', '16:00', 610, 2873, true);
const UX = offer('r2', 'UX', 'LIS', 'GRU', '2027-01-15', '20:05', '2027-01-16', '05:05', 720, 2696, false);
const wrap = (ui: React.ReactNode) => render(<QueryClientProvider client={new QueryClient()}><MemoryRouter>{ui}</MemoryRouter></QueryClientProvider>);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function cockpit(trip: Record<string, any>, offers: (origin: string) => unknown[]) {
  sb.offers = offers;
  const saves: Array<Record<string, any>> = []; // eslint-disable-line @typescript-eslint/no-explicit-any
  const Host = () => {
    const [t, setT] = useState(trip);
    return <DraftCockpit trip={t as never} onSave={(n) => { saves.push(n as never); setT(n as never); }} onActivate={() => {}} onClose={() => {}} onUpdateTrip={() => {}} />;
  };
  wrap(<Host />);
  await waitFor(() => expect(saves.length).toBeGreaterThan(0), { timeout: 8000 });
  return saves;
}
const both = (o: string) => (o === 'LIS' ? [LATAM, UX] : [GOL]);
const FAIXA = /KINU encontrou: com escala · chega 07:55 \(\+1\) · ida \+ volta R\$ 6\.836\/pessoa · R\$ 27\.344 para 4 pagantes · preço de referência/;

describe('M34 — teto honesto (voo encontrado e não aplicado)', () => {
  it('(1)(2)(3) faixa com preço e pagantes; análise com dois números; aplicar → flights.planned = total da faixa e análise volta a um número', async () => {
    const { trip } = await criar(P_LIS, ok(LIS));
    expect(trip.budgetSource).toBe('user');
    const saves = await cockpit(trip, both);
    const pend = saves[0];
    const plan = planBreakdown(pend as never);
    const budget = Number(pend.budget);
    const found = plan.total - plan.flights + 27344;
    // (1) faixa — "menor preço" sai: a volta aplicada (LATAM 2.873) não é a mais barata da lista (UX 2.696)
    const faixa = await screen.findByText(FAIXA);
    expect(faixa.textContent).not.toMatch(/menor preço/);
    const q = pendingFlightQuote(pend);
    expect(q!.total).toBe(27344);
    // (2) análise: os dois números
    const estim = plan.total <= budget ? 'dentro do teto' : `${brl(plan.total - budget)} acima do teto`;
    const ach = found <= budget ? 'dentro do teto' : `${brl(found - budget)} acima`;
    const linha = `Análise: ${estim} com o voo estimado · ${ach} com o voo encontrado`;
    expect(analysisSummary(pend)).toBe(linha);
    expect(screen.getByText(linha)).toBeTruthy();
    // (3) invariante R3: clicar "aplicar" → flights.planned = total da faixa
    fireEvent.click(screen.getByRole('button', { name: 'aplicar' }));
    await waitFor(() => expect(saves.length).toBeGreaterThan(1));
    const depois = saves.at(-1)!;
    expect(depois.finances.categories.flights.planned).toBe(q!.total);
    expect(depois.kinuFlightSearch.pending).toBe(false);
    expect(analysisSummary(depois)).not.toMatch(/com o voo/);
    expect(analysisSummary(depois)).toBe(`Análise: ${planBreakdown(depois as never).total <= Number(depois.budget) ? 'dentro do teto' : `${brl(planBreakdown(depois as never).total - Number(depois.budget))} acima do teto`}`);
  });

  it('(4) sem teto informado: faixa com preço, análise como hoje', async () => {
    const { trip } = await criar({ ...P_LIS, orcamento_total: undefined }, ok(LIS));
    expect(trip.budgetSource).not.toBe('user');
    const saves = await cockpit(trip, both);
    await screen.findByText(FAIXA);
    expect(analysisSummary(saves[0])).not.toMatch(/com o voo/);
  });

  it('(5) viagem do motor (nem composta nem importada): sem faixa e sem mudança na análise', async () => {
    const { trip } = await criar(P_LIS, () => ({ data: { ok: false, motivo: 'x' }, error: null }));
    expect(trip.composedBy).toBe('motor');
    const saves = await cockpit(trip, both);
    expect(screen.queryByText(/KINU encontrou/)).toBeNull();
    expect(analysisSummary(saves[0])).not.toMatch(/com o voo/);
  });

  it('(6) só a ida cotada: a volta entra pela estimativa e o texto diz "(volta estimada)"', async () => {
    const { trip } = await criar(P_LIS, ok(LIS));
    const saves = await cockpit(trip, (o) => (o === 'LIS' ? [] : [GOL]));
    const est = trip.returnFlight.option.price;
    const faixa = await screen.findByText(/KINU encontrou/);
    expect(faixa.textContent).toContain(`ida + volta ${brl(3963 + est)}/pessoa (volta estimada)`);
    expect(faixa.textContent).toContain(`${brl((3963 + est) * 4)} para 4 pagantes`);
    expect(pendingFlightQuote(saves[0])!.retEstimated).toBe(true);
  });
});
