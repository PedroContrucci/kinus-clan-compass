// M31c — o roteiro criado pelo chat é composto pelo agente (modo "compor"), com o motor de reserva.
// Caminho real: ação criar_viagem → composeDraft → store → cartão/tela/cockpit. O kinu-ai é simulado pelas
// fixtures reais de 02/12/2026; nenhuma chamada à produção.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, waitFor, cleanup, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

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
import { buildDraftTrip } from '@/lib/createTrip';
import { finishFlowTrip, kinuDidLines } from '@/lib/onboardingFlow';
import { clearTrips, listTrips, type StoredTrip } from '@/lib/tripStore';
import { itemIdsOf } from '@/lib/draftItinerary';
import { RoteiroDia } from '@/components/cockpit/RoteiroDia';
import { DraftCockpit } from '@/components/cockpit/DraftCockpit';
import { composeDraft, COMPOSE_TIMEOUT_MS } from '@/lib/composeTrip';
import { keepsItems, needsRegenerateConfirm, replanFor, replanImportedTrip } from '@/lib/importItinerary';
import { replanTrip } from '@/lib/replanItinerary';
import { flightAppliedNotice } from '@/lib/flightRanking';
import { offerToSelected, type ReferenceOffer } from '@/lib/flightModel';
import type { TripActivity } from '@/types/trip';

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
const catItems = (t: { days: Array<{ activities: Array<{ id: string; name: string }> }> }) => t.days.flatMap((d) => d.activities).filter((a) => !/-slot-/.test(a.id));
const nomes = (t: { days: Array<{ activities: Array<{ name: string; id: string }> }> }) => catItems(t).map((a) => a.name);

beforeEach(() => { localStorage.clear(); clearTrips(); sb.invoke.mockReset(); sb.events.length = 0; sb.toastErrors.length = 0; });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('M31c — sucesso pelo caminho real (ação → store)', () => {
  it('Rio: composta; Forte 09:30 sai (R10) e a viagem continua composta; logística fica; pedido e 30 s no invoke', async () => {
    const calls: Array<{ body: Record<string, any>; headers: unknown; timeout?: number }> = []; // eslint-disable-line @typescript-eslint/no-explicit-any
    const { trip, ref } = await criar(P_RIO, (o) => { calls.push(o as never); return { data: resposta(RIO), error: null }; });
    expect(trip.composedBy).toBe('agente');
    expect(trip.importedFrom).toBeUndefined();
    expect(nomes(trip)).toHaveLength(22);
    expect(nomes(trip)).not.toContain('Forte de Copacabana');
    expect(nomes(trip)).toContain('Cristo Redentor (Corcovado)');
    const ids = trip.days.flatMap((d: any) => d.activities.map((a: any) => a.id)); // eslint-disable-line @typescript-eslint/no-explicit-any
    for (const slot of ['slot-checkin', 'slot-checkout', 'slot-transfer', 'slot-flight-back', 'slot-flight-out']) expect(ids.some((i: string) => i.endsWith(slot))).toBe(true);
    expect(catItems(trip).every((a: any) => !a.foraDaJanela && !a.semValor && a.importedFrom === undefined)).toBe(true); // eslint-disable-line @typescript-eslint/no-explicit-any
    expect(calls).toHaveLength(1);
    expect(calls[0].body).toMatchObject({ mode: 'compor', destino: 'Rio de Janeiro', pedido: PEDIDO });
    expect(String(calls[0].body.fatos)).toMatch(/^FATOS DA VIAGEM/);
    expect(calls[0].headers).toEqual({ 'x-kinu-test': '1' });
    expect(calls[0].timeout).toBe(30_000);
    expect(ref.current!.pendingNavigation?.tripId).toBe(trip.id);
    expect(ref.current!.messages.at(-1)!.content).toMatch(/^✈️ Rascunho de Rio de Janeiro criado/);
    expect(sb.events.find(([n]) => n === 'trip.composed')![1]).toMatchObject({ composed_by: 'agente', trip_id: trip.id });
    expect(sb.events.find(([n]) => n === 'trip.composed')![1]).not.toHaveProperty('motivo');
    // R5 — cartão
    // o N é o mesmo que o cartão do motor já contava (ids do catálogo + slots de logística); só ganha o sufixo
    expect(kinuDidLines(trip).itinerary).toMatch(new RegExp(`^${trip.days.length} dias com \\d+ atividades do catálogo · roteiro montado pelo KINU AI$`));
    expect(kinuDidLines(trip).itinerary).not.toMatch(/seu roteiro/);
  });

  it('Lisboa: composta com os 26 itens, sem aviso de janela nem dia fechado', async () => {
    const { trip } = await criar(P_LIS, ok(LIS));
    expect(trip.composedBy).toBe('agente');
    expect(nomes(trip)).toHaveLength(26);
    expect(nomes(trip)).toContain(MAAT);
    expect(catItems(trip).some((a: any) => a.foraDaJanela)).toBe(false); // eslint-disable-line @typescript-eslint/no-explicit-any
  });

  it('R5 — tela: nenhum selo "Do seu roteiro" em nenhum dia da composta', async () => {
    const { trip } = await criar(P_RIO, ok(RIO));
    trip.days.forEach((d: any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
      const { unmount } = render(
        <RoteiroDia dayNumber={d.day} date={new Date(d.date)} activities={d.activities as TripActivity[]} destination="Rio de Janeiro" liveLegs={null}
          expandedIds={new Set()} onToggleExpand={() => {}} onCollapseAll={() => {}} renderMap={() => null} routeOpen={false} onRouteToggle={() => {}} onSwap={() => {}} />,
      );
      expect(screen.queryByTestId('roteiro-selo-importado')).toBeNull();
      expect(screen.queryByText('Do seu roteiro')).toBeNull();
      unmount();
    });
  });
});

describe('M31c — reserva (R3): motor intacto, sem erro para o usuário', () => {
  let motorIds: string[];
  beforeEach(async () => {
    const plan = planFromAgent(P_RIO, 'São Paulo')!;
    const t = await buildDraftTrip(plan.input);
    motorIds = itemIdsOf(finishFlowTrip(t as StoredTrip, { cap: plan.cap, children: plan.children, originSource: plan.origin.source, createdVia: 'kinu' }).days);
  });
  const um = (fx: Fx): Fx => Object.fromEntries(Object.entries(fx).map(([d, l]) => [d, l.slice(0, 1)]));
  const casos: Array<[string, Compor, string]> = [
    ['ok:false', () => ({ data: { ok: false, motivo: 'composicao_rala' }, error: null }), 'composicao_rala'],
    ['erro do invoke', () => ({ data: null, error: { message: 'boom' } }), 'erro'],
    ['exceção do invoke', () => { throw new Error('rede'); }, 'erro'],
    ['datas que não batem', () => ({ data: resposta({ '2027-02-01': RIO['2027-01-19'], '2027-02-02': RIO['2027-01-20'] }), error: null }), 'datas_nao_batem'],
    ['menos de 2 reconhecidos por dia', () => ({ data: resposta(um(RIO)), error: null }), 'composicao_rala'],
    ['nomes que o cliente não reconhece', () => ({ data: resposta(Object.fromEntries(Object.entries(RIO).map(([d, l]) => [d, l.map((s) => `${s.slice(0, 6)}Lugar Inventado ${d}`)]))), error: null }), 'composicao_rala'],
  ];
  it.each(casos)('%s', async (_n, compor, motivo) => {
    const { trip, ref } = await criar(P_RIO, compor);
    expect(trip.composedBy).toBe('motor');
    expect(itemIdsOf(trip.days)).toEqual(motorIds);
    expect(sb.toastErrors).toHaveLength(0);
    expect(ref.current!.messages.at(-1)!.content).toMatch(/^✈️ Rascunho de Rio de Janeiro criado/);
    expect(sb.events.find(([n]) => n === 'trip.composed')![1]).toMatchObject({ composed_by: 'motor', motivo });
    expect(kinuDidLines(trip).itinerary).not.toMatch(/KINU AI/);
    expect(kinuDidLines(trip).itinerary).toMatch(/^\d+ dias com \d+ atividades do catálogo/);
  });

  it('tempo esgotado: respeita 30 s (falha se o limite não for respeitado)', async () => {
    const plan = planFromAgent(P_RIO, 'São Paulo')!;
    const built = finishFlowTrip((await buildDraftTrip(plan.input)) as StoredTrip, { cap: plan.cap, children: plan.children, originSource: plan.origin.source, createdVia: 'kinu' });
    let opts: { timeout?: number; signal?: AbortSignal } = {};
    sb.invoke.mockImplementation((_n: string, o: typeof opts) => { opts = o; return new Promise(() => {}); }); // nunca responde
    vi.useFakeTimers();
    let done = false;
    const p = composeDraft(built, PEDIDO).then((r) => { done = true; return r; });
    await vi.advanceTimersByTimeAsync(COMPOSE_TIMEOUT_MS - 1);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    const r = await p;
    expect(COMPOSE_TIMEOUT_MS).toBe(30_000);
    expect(done).toBe(true);
    expect(r).toMatchObject({ composedBy: 'motor', motivo: 'timeout' });
    expect(opts.timeout).toBe(30_000);
    expect(opts.signal?.aborted).toBe(true);
    expect(itemIdsOf(r.trip.days)).toEqual(itemIdsOf(built.days));
  });
});

describe('M31c — R7: espera e viagem gravada uma vez', () => {
  it('linha de espera; nada no storage até voltar; 2ª mensagem na espera não atrapalha; depois ack', async () => {
    let soltar: (v: unknown) => void = () => {};
    const pendente = new Promise((res) => { soltar = res; });
    sb.invoke.mockImplementation(async (_n: string, opts: { body: Record<string, unknown> }) => {
      if (opts.body.mode === 'compor') return pendente;
      if (opts.body.message === 'outra coisa') return { data: { message: 'Claro.' }, error: null };
      return { data: { message: 'Montando.', proposedActions: [{ type: 'criar_viagem', params: P_RIO }] }, error: null };
    });
    const ref = mount();
    await act(async () => { await ref.current!.sendMessage(PEDIDO); });
    const m = ref.current!.messages.find((x) => x.proposedActions)!;
    await act(async () => { ref.current!.applyProposedAction(m.id, 0); });
    await waitFor(() => expect(ref.current!.messages.some((x) => x.content === 'Montando o roteiro com o catálogo…')).toBe(true), { timeout: 20000 });
    expect(listTrips()).toHaveLength(0); // ninguém abre/edita/ativa um rascunho que ainda não existe
    expect(ref.current!.pendingNavigation).toBeFalsy();
    await act(async () => { await ref.current!.sendMessage('outra coisa'); });
    expect(ref.current!.messages.at(-1)!.content).toBe('Claro.');
    expect(listTrips()).toHaveLength(0);
    await act(async () => { soltar({ data: resposta(RIO), error: null }); });
    await waitFor(() => expect(listTrips()).toHaveLength(1));
    expect((listTrips()[0] as Record<string, unknown>).composedBy).toBe('agente');
    expect(ref.current!.messages.some((x) => x.content === 'Montando o roteiro com o catálogo…')).toBe(false);
    expect(ref.current!.messages.at(-1)!.content).toMatch(/^✈️ Rascunho de Rio de Janeiro criado/);
    const compor = sb.invoke.mock.calls.filter((c) => c[1].body.mode === 'compor');
    expect(compor).toHaveLength(1);
    expect(compor[0][1].body.pedido).toBe(PEDIDO); // o pedido do clique, não a 2ª mensagem
  });
});

describe('M31c — R6: voo cotado não é aplicado sozinho; itens preservados', () => {
  it('predicados: composta preserva e confirma regerar; motor e importada seguem como eram', async () => {
    const { trip } = await criar(P_RIO, ok(RIO));
    const t = trip as Record<string, unknown>;
    expect(keepsItems(t)).toBe(true);
    expect(replanFor(t)).toBe(replanImportedTrip);
    expect(needsRegenerateConfirm(t)).toBe(true);
    expect(keepsItems({ composedBy: 'motor' })).toBe(false);
    expect(replanFor({ composedBy: 'motor' })).toBe(replanTrip);
    expect(keepsItems({ importedFrom: 'user' })).toBe(true);
    expect(keepsItems({})).toBe(false);
    expect(flightAppliedNotice(false, true)).toEqual({ title: 'Voo do KINU aplicado', description: 'O roteiro do KINU foi mantido; só os horários do voo mudaram.' });
    expect(flightAppliedNotice(true)).toEqual({ title: 'Voo do KINU aplicado', description: 'Seu roteiro foi mantido; só os horários do voo mudaram.' });
    expect(flightAppliedNotice(false)).toEqual({ title: 'Voo do KINU aplicado ✈️', description: 'Roteiro refeito com os horários do voo.' });
  });

  const offer = (id: string, from: string, to: string, date: string, time: string, min: number, price: number): ReferenceOffer => ({
    id, airline: 'JJ', route: `${from} → ${to}`, isDirect: true, connectionCities: [], duration: '', durationMinutes: min, price,
    departureTime: time, arrivalTime: '', departureAirport: from, arrivalAirport: to,
    segments: [{ departure: { iataCode: from, at: `${date}T${time}:00` }, arrival: { iataCode: to, at: `${date}T${time}:00` } }],
  });
  const wrap = (ui: React.ReactNode) => render(<QueryClientProvider client={new QueryClient()}><MemoryRouter>{ui}</MemoryRouter></QueryClientProvider>);
  void offerToSelected;

  async function cockpitSaves(trip: Record<string, any>) { // eslint-disable-line @typescript-eslint/no-explicit-any
    sb.offers = (origin: string) => {
      const out = origin === 'GRU' || origin === 'CGH' || origin === 'SAO' || origin === 'VCP';
      const f = trip.flights;
      return out
        ? [offer('o1', origin, 'GIG', String(f.outbound.departureDate).slice(0, 10), '07:00', 90, 1000)]
        : [offer('r1', origin, 'GRU', String(f.return.departureDate).slice(0, 10), '16:00', 90, 1000)];
    };
    const saves: Array<Record<string, any>> = []; // eslint-disable-line @typescript-eslint/no-explicit-any
    const Host = () => {
      const [t, setT] = useState(trip);
      return <DraftCockpit trip={t as never} onSave={(n) => { saves.push(n as never); setT(n as never); }} onActivate={() => {}} onClose={() => {}} onUpdateTrip={() => {}} />;
    };
    wrap(<Host />);
    await waitFor(() => expect(saves.length).toBeGreaterThan(0), { timeout: 8000 });
    return saves;
  }

  it('cockpit: composta → só marca pendente (faixa "KINU encontrou … aplicar"), dias intactos; aplicar mantém os itens', async () => {
    const { trip } = await criar(P_RIO, ok(RIO));
    const antes = itemIdsOf(trip.days);
    const saves = await cockpitSaves(trip);
    expect(saves[0].kinuFlightSearch?.pending).toBe(true);
    expect(itemIdsOf(saves[0].days)).toEqual(antes);
    expect(saves[0].composedBy).toBe('agente');
    const btn = await screen.findByRole('button', { name: 'aplicar' });
    expect(screen.getByText(/KINU encontrou/)).toBeTruthy();
    fireEvent.click(btn);
    await waitFor(() => expect(saves.length).toBeGreaterThan(1));
    const depois = saves.at(-1)!;
    expect(depois.composedBy).toBe('agente');
    expect(nomes(depois as never)).toEqual(nomes(trip as never)); // itens do agente preservados na troca
  });

  it('controle: o mesmo cockpit com rascunho do motor aplica o voo sozinho (sem faixa)', async () => {
    const { trip } = await criar(P_RIO, () => ({ data: { ok: false, motivo: 'x' }, error: null }));
    expect(trip.composedBy).toBe('motor');
    const saves = await cockpitSaves(trip);
    expect(saves[0].kinuFlightSearch?.pending).not.toBe(true);
    expect(screen.queryByRole('button', { name: 'aplicar' })).toBeNull();
  });
});

describe('M31c — R12: Wizard e fluxo curto NÃO chamam o modo "compor"', () => {
  const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? (f === 'test' ? [] : walk(p)) : /\.tsx?$/.test(f) ? [p] : [];
  });
  it('só o chat (KinuAIContext) importa composeTrip; nenhum arquivo do wizard/fluxo curto cita "compor"', () => {
    const users = walk('src').filter((f) => /composeTrip['"]/.test(readFileSync(f, 'utf8')) && !f.endsWith('composeTrip.ts'));
    expect(users).toEqual([join('src', 'contexts', 'KinuAIContext.tsx')]);
    for (const f of ['src/components/wizard/NewPlanningWizard.tsx', 'src/components/onboarding/FirstTripFlow.tsx', 'src/pages/NewPlanejar.tsx']) {
      expect(readFileSync(f, 'utf8')).not.toMatch(/compor|composeDraft|composeTrip/);
    }
  });
});
