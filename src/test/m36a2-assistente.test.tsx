// M36a2 — voo estimado na visão, atalhos na frente e no Início. Caminho real: provider → chip → mensagem. Relógio simulado.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { useEffect } from 'react';
const sb = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: sb.invoke } } }));
vi.mock('@/lib/kinuAuthHeader', () => ({ kinuAuthHeaders: async () => ({}) }));
vi.mock('@/lib/kinuEvents', () => ({ trackEvent: () => {} }));
vi.mock('@/lib/onboarding', () => ({ readCachedPrefs: () => ({}), fetchOnboardingPrefs: async () => ({}) }));
vi.mock('@/components/cla/ClaSuggestHost', () => ({ openClaSuggest: () => {} }));
import { KinuAIProvider, useKinuAI } from '@/contexts/KinuAIContext';
import { KinuAIMessage } from '@/components/ai/KinuAIMessage';
import { KinuQuickActions } from '@/components/ai/KinuQuickActions';
import { buildDraftTrip } from '@/lib/createTrip';
import { addTrip, clearTrips, getTrip, type StoredTrip } from '@/lib/tripStore';
import { kinuDidLines } from '@/lib/onboardingFlow';
import { offerToSelected } from '@/lib/flightModel';
import { VISOES } from '@/lib/visoes';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const mk = async (id: string, city: string, code: string, extra: Record<string, unknown> = {}) => addTrip({ ...(await buildDraftTrip({
  originCity: 'São Paulo', originAirportCode: 'GRU', destinationCity: city, destinationAirportCode: code,
  departureDate: new Date(2026, 11, 4, 12), returnDate: new Date(2026, 11, 7, 12),
  adults: 2, children: [], infants: 0, budgetTier: 'comfort', travelStyle: 'comfort', budgetAmount: 20000,
  travelInterests: [], priorities: [],
} as never)), id, status: 'active', ...extra } as StoredTrip);

const Host = ({ tripId }: { tripId?: string }) => {
  const k = useKinuAI();
  useEffect(() => { k.setTripContext(tripId ? { tripId, destination: 'Rio de Janeiro', startDate: '2026-12-04', endDate: '2026-12-07' } : null); }, [tripId]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div><KinuQuickActions />{k.messages.map((m) => <KinuAIMessage key={m.id} message={m} />)}</div>;
};
const abrir = (tripId?: string) => render(<KinuAIProvider><Host tripId={tripId} /></KinuAIProvider>);
const tela = () => document.body.textContent ?? '';
const conta = (s: string) => tela().split(s).length - 1;
const chips = () => screen.queryAllByRole('button').map((b) => b.textContent ?? '');
const clicar = (re: RegExp) => fireEvent.click(screen.getByRole('button', { name: re }));

beforeEach(() => { localStorage.clear(); clearTrips(); sb.invoke.mockReset(); vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 11, 4, 9)); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('M36a2', () => {
  it('a. cena da prova: Rio ativo, voo estimado, sem cotação → linha da tela da viagem, uma vez, sem caixa', async () => {
    const t = await mk('rio', 'Rio de Janeiro', 'GIG', { outboundFlight: { source: 'estimate', priceSource: 'route' } });
    const linha = kinuDidLines(getTrip('rio') as Any).flight;
    expect(linha).toMatch(/^Voo estimado ·/);
    abrir('rio'); clicar(/Meu voo/);
    expect(conta(linha)).toBe(1);
    expect(screen.queryByTestId('painel-voo')).toBeNull();
    expect(tela()).toContain('consultei: voo');
    expect(tela()).not.toContain('Sem voo encontrado');
    expect(VISOES.voo.texto(VISOES.voo.ler(t, {}, new Date()))).toBe(linha);
    console.log('M36A2-voo-estimado:', linha);
  });

  it('b. confirmado: "Voo confirmado · …" com a linha de escolha', async () => {
    const t = await mk('rio', 'Rio de Janeiro', 'GIG', { outboundFlight: { ...offerToSelected({ id: 'o1', airline: 'GOL', route: 'GRU → GIG', isDirect: true, connectionCities: [], duration: '', durationMinutes: 60, price: 900, departureTime: '08:00', arrivalTime: '09:00', departureAirport: 'GRU', arrivalAirport: 'GIG', segments: [{ departure: { iataCode: 'GRU', at: '2026-12-04T08:00:00' }, arrival: { iataCode: 'GIG', at: '2026-12-04T09:00:00' } }] }, { date: new Date(2026, 11, 4), fromCity: 'São Paulo', toCity: 'Rio de Janeiro' }), source: 'confirmed', chosenBy: 'user' } });
    const txt = VISOES.voo.texto(VISOES.voo.ler(t, {}, new Date()));
    expect(txt).toMatch(/^Voo confirmado · /);
    abrir('rio'); clicar(/Meu voo/);
    expect(tela()).toContain('Voo confirmado · ');
    console.log('M36A2-voo-confirmado:', JSON.stringify(txt));
  });

  it('c. sem voo nenhum → "Esta viagem ainda não tem voo.", uma vez, sem caixa', async () => {
    await mk('rio', 'Rio de Janeiro', 'GIG', { outboundFlight: undefined });
    abrir('rio'); clicar(/Meu voo/);
    expect(conta('Esta viagem ainda não tem voo.')).toBe(1);
    expect(screen.queryByTestId('painel-voo')).toBeNull();
    expect(tela()).toContain('consultei: voo');
    console.log('M36A2-voo-sem:', 'Esta viagem ainda não tem voo.');
  });

  it('d. ordem: os dois chips novos são os dois primeiros', async () => {
    await mk('rio', 'Rio de Janeiro', 'GIG');
    abrir('rio');
    const c = chips();
    expect(c[0]).toMatch(/Meu dia de hoje/);
    expect(c[1]).toMatch(/Meu voo/);
    expect(c.length).toBeGreaterThan(2);
  });

  describe('e. Início (sem viagem aberta nem escolhida)', () => {
    it('uma em curso → chips presentes e agem sobre ela', async () => {
      await mk('rio', 'Rio de Janeiro', 'GIG');
      await mk('lis', 'Lisboa', 'LIS', { startDate: '2027-01-10', endDate: '2027-01-15', days: [{ day: 1, date: '2027-01-10', activities: [] }] });
      abrir(undefined);
      expect(chips()[0]).toMatch(/Meu dia de hoje/);
      clicar(/Meu dia de hoje/);
      expect(tela()).toContain('consultei: hoje');
      expect(tela()).toMatch(/Hoje · dia 1 de /);
    });
    it('duas em curso → sem chip', async () => {
      await mk('rio', 'Rio de Janeiro', 'GIG');
      await mk('sp', 'Salvador', 'SSA');
      abrir(undefined);
      expect(chips().some((c) => /Meu dia de hoje|Meu voo/.test(c))).toBe(false);
    });
    it('nenhuma em curso → sem "Meu dia de hoje"', async () => {
      await mk('rio', 'Rio de Janeiro', 'GIG', { status: 'draft' });
      abrir(undefined);
      expect(chips().some((c) => /Meu dia de hoje/.test(c))).toBe(false);
    });
  });
});
