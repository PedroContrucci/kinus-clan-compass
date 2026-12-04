// M36a — painéis hoje/voo dentro da conversa, por atalho e sem modelo.
// Caminho real: KinuAIProvider → chip (KinuQuickActions) → mensagem (KinuAIMessage) → texto na tela. Relógio simulado.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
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
import { addTrip, clearTrips, getTrip, updateTrip, type StoredTrip } from '@/lib/tripStore';
import { linhaHoje } from '@/lib/hoje';
import { VISOES } from '@/lib/visoes';
import { offerToSelected, writeFlightsThrough, type ReferenceOffer } from '@/lib/flightModel';
import { pendingFlightLine, pendingFlightQuote, flightChoiceLine } from '@/lib/flightRanking';
import { analysisSummary } from '@/lib/cockpitLines';
import fixture from './fixtures/hoje-paridade.json';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const mk = async (extra: Record<string, unknown> = {}) => addTrip({ ...(await buildDraftTrip({
  originCity: 'São Paulo', originAirportCode: 'GRU', destinationCity: 'Lisboa', destinationAirportCode: 'LIS',
  departureDate: new Date(2027, 0, 10, 12), returnDate: new Date(2027, 0, 15, 12),
  adults: 2, children: [{ age: 8 }, { age: 12 }], infants: 0, budgetTier: 'comfort', travelStyle: 'comfort', budgetAmount: 25000,
  travelInterests: [], priorities: [],
} as never)), id: 'lis', status: 'active', ...extra } as StoredTrip);

const Host = ({ tripId }: { tripId?: string }) => {
  const k = useKinuAI();
  useEffect(() => { k.setTripContext(tripId ? { tripId, destination: 'Lisboa', startDate: '2027-01-10', endDate: '2027-01-15' } : null); }, [tripId]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div><KinuQuickActions />{k.messages.map((m) => <KinuAIMessage key={m.id} message={m} />)}</div>;
};
const abrir = (tripId?: string) => render(<KinuAIProvider><Host tripId={tripId} /></KinuAIProvider>);
const em = (d: number, h: number, m = 0) => { vi.setSystemTime(new Date(2027, 0, d, h, m)); };
const tela = () => document.body.textContent ?? '';

beforeEach(() => { localStorage.clear(); clearTrips(); sb.invoke.mockReset(); vi.useFakeTimers({ toFake: ['Date'] }); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('M36a — painéis na conversa', () => {
  it('a. 13/01 07:00: "Meu dia de hoje" → texto, "consultei: hoje" e 6 itens; sem invoke', async () => {
    em(13, 7); await mk(); abrir('lis');
    fireEvent.click(screen.getByRole('button', { name: /Meu dia de hoje/ }));
    expect(tela()).toMatch(/Hoje · dia 4 de 6 · Próximo 08:00 .+/);
    expect(tela()).toContain('consultei: hoje');
    expect(screen.getAllByTestId('hoje-item')).toHaveLength(6);
    expect(sb.invoke).not.toHaveBeenCalled();
    console.log('M36A-a TELA:', tela().slice(0, 160));
  });

  it('b. "Feito" no painel da conversa: item riscado e doneAt no store', async () => {
    em(13, 7); await mk(); abrir('lis');
    fireEvent.click(screen.getByRole('button', { name: /Meu dia de hoje/ }));
    const li = screen.getAllByTestId('hoje-item')[0];
    const id = (getTrip('lis') as Any).days.flatMap((d: Any) => d.activities).find((a: Any) => li.textContent!.includes(a.name)).id;
    expect((getTrip('lis') as Any).days.flatMap((d: Any) => d.activities).find((a: Any) => a.id === id).doneAt).toBeUndefined();
    await act(async () => { fireEvent.click(li.querySelector('button')!.textContent === 'Feito' ? li.querySelector('button')! : li.querySelectorAll('button')[0]); });
    expect(screen.getAllByTestId('hoje-item')[0].className).toMatch(/opacity-50/);
    expect(screen.getAllByTestId('hoje-item')[0].querySelector('.line-through')).not.toBeNull();
    expect((getTrip('lis') as Any).days.flatMap((d: Any) => d.activities).find((a: Any) => a.id === id).doneAt).toMatch(/^2027-01-13/);
  });

  it('c. fora das datas: o chip "Meu dia de hoje" não aparece; "Meu voo" sim', async () => {
    em(20, 7); await mk(); abrir('lis');
    expect(screen.queryByRole('button', { name: /Meu dia de hoje/ })).toBeNull();
    expect(screen.getByRole('button', { name: /Meu voo/ })).toBeTruthy();
  });

  it('sem viagem: nenhum chip novo; publicar sem viagem diz "Abra uma viagem para eu mostrar."', async () => {
    em(13, 7); await mk();
    const ref: { k: ReturnType<typeof useKinuAI> | null } = { k: null };
    const P = () => { ref.k = useKinuAI(); return null; };
    render(<KinuAIProvider><P /></KinuAIProvider>);
    await act(async () => { ref.k!.publicarPainel('hoje'); });
    expect(ref.k!.messages.at(-1)!.content).toBe('Abra uma viagem para eu mostrar.');
    expect(sb.invoke).not.toHaveBeenCalled();
  });

  it('hoje fora da viagem (mensagem direta): "Hoje não cai dentro desta viagem."', async () => {
    em(20, 7); const t = await mk();
    expect(VISOES.hoje.ler(t, {}, new Date())).toBeNull();
    expect(VISOES.hoje.texto(null)).toBe('Hoje não cai dentro desta viagem.');
  });

  describe('d. voo — três estados', () => {
    const o = (id: string, airline: string, from: string, to: string, date: string, dep: string, arrDate: string, arr: string, min: number, price: number, isDirect: boolean): ReferenceOffer => ({
      id, airline, route: `${from} → ${to}`, isDirect, connectionCities: isDirect ? [] : ['MAD'], duration: '', durationMinutes: min, price,
      departureTime: dep, arrivalTime: arr, departureAirport: from, arrivalAirport: to,
      segments: [{ departure: { iataCode: from, at: `${date}T${dep}:00` }, arrival: { iataCode: to, at: `${arrDate}T${arr}:00` } }],
    });
    const GOL = offerToSelected(o('o1', 'GOL', 'GRU', 'LIS', '2027-01-10', '18:10', '2027-01-11', '07:55', 645, 3963, false), { date: new Date(2027, 0, 10), fromCity: 'São Paulo', toCity: 'Lisboa' });
    const LATAM = offerToSelected(o('r1', 'LATAM', 'LIS', 'GRU', '2027-01-15', '08:50', '2027-01-15', '16:00', 610, 2873, true), { date: new Date(2027, 0, 15), fromCity: 'Lisboa', toCity: 'São Paulo' });
    const busca = { key: 'k', searchedAt: '2026-12-04T10:00:00', outbound: [GOL], return: [LATAM], pending: true };
    const clicar = () => fireEvent.click(screen.getByRole('button', { name: /Meu voo/ }));

    it('(c) sem busca → "Sem voo encontrado ainda nesta viagem."', async () => {
      em(5, 7); await mk(); abrir('lis'); clicar();
      expect(tela()).toContain('Sem voo encontrado ainda nesta viagem.');
      expect(tela()).toContain('consultei: voo');
      console.log('M36A-voo-c:', screen.getByTestId('painel-voo').textContent);
    });

    it('(a) pendente → pendingFlightLine + analysisSummary, idênticos às funções do DraftCockpit', async () => {
      em(5, 7); await mk({ status: 'draft', budgetSource: 'user', kinuFlightSearch: busca });
      const t = getTrip('lis') as Any;
      const q = pendingFlightQuote(t)!;
      expect(q.total).toBe(27344);
      const esperado = `${pendingFlightLine(q)}\n${analysisSummary(t)}`;
      abrir('lis'); clicar();
      const txt = screen.getByTestId('painel-voo').textContent!;
      expect(VISOES.voo.texto(VISOES.voo.ler(t, {}, new Date()))).toBe(esperado);
      expect(screen.getAllByText(/ida \+ volta R\$ 6\.836\/pessoa · R\$ 27\.344 para 4 pagantes · .*preço de referência/).length).toBeGreaterThan(0);
      expect(tela()).toContain(analysisSummary(t));
      console.log('M36A-voo-a:', JSON.stringify(txt), '| mensagem:', JSON.stringify(esperado));
    });

    it('(b) aplicado → flightChoiceLine (mesma do cockpit)', async () => {
      em(5, 7); const t0 = await mk({ status: 'draft', budgetSource: 'user' });
      const ap = writeFlightsThrough({ ...(t0 as Any) }, { ...GOL, chosenBy: 'kinu', kinuPick: { reasons: [] } } as Any, { ...LATAM, chosenBy: 'kinu' } as Any);
      updateTrip('lis', () => ({ ...ap, kinuFlightSearch: { ...busca, pending: false } }) as Any);
      const t = getTrip('lis') as Any;
      abrir('lis'); clicar();
      const txt = screen.getByTestId('painel-voo').textContent!;
      expect(txt).toMatch(/^KINU escolheu: GOL · com escala · chega 07:55 \(\+1\) · ida \+ volta R\$ 6\.836\/pessoa/);
      expect(txt).toBe(VISOES.voo.texto(VISOES.voo.ler(t, {}, new Date())));
      expect(flightChoiceLine(t.outboundFlight, { returnFlight: t.returnFlight, total: Math.round(t.finances.categories.flights.planned), payers: 4 })).toBe(txt);
      console.log('M36A-voo-b:', JSON.stringify(txt));
    });
  });

  it('e. paridade da linha: fixture escrito à mão × linhaHoje', () => {
    expect(fixture.casos.length).toBeGreaterThanOrEqual(8);
    for (const c of fixture.casos) {
      const [y, mo, d, h, mi] = c.agora;
      expect(linhaHoje(c.trip as Any, new Date(y, mo - 1, d, h, mi)), c.nome).toBe(c.esperado);
    }
  });
});
