/* eslint-disable @typescript-eslint/no-explicit-any */
// M36d — acabamento do assistente. Caminho real: componentes montados, texto na tela. Relógio simulado.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: vi.fn() }, auth: { getSession: async () => ({ data: { session: null } }) } } }));
vi.mock('@/lib/kinuAuthHeader', () => ({ kinuAuthHeaders: async () => ({}) }));
vi.mock('@/lib/kinuEvents', () => ({ trackEvent: () => {} }));
vi.mock('@/lib/onboarding', () => ({ readCachedPrefs: () => ({}), fetchOnboardingPrefs: async () => ({}) }));
vi.mock('@/components/cla/ClaSuggestHost', () => ({ openClaSuggest: () => {} }));
import { KinuAIProvider } from '@/contexts/KinuAIContext';
import { KinuAIMessage } from '@/components/ai/KinuAIMessage';
import { KinuAIChatTela } from '@/components/ai/KinuAIChatTela';
import { HojeCard } from '@/components/hoje/HojeCard';
import { buildDraftTrip } from '@/lib/createTrip';
import { addTrip, clearTrips, type StoredTrip } from '@/lib/tripStore';
import { kinuDidLines } from '@/lib/onboardingFlow';

const mk = async (id: string, extra: Record<string, unknown> = {}) => addTrip({ ...(await buildDraftTrip({
  originCity: 'São Paulo', originAirportCode: 'GRU', destinationCity: 'Lisboa', destinationAirportCode: 'LIS',
  departureDate: new Date(2026, 11, 6, 12), returnDate: new Date(2026, 11, 11, 12),
  adults: 2, children: [], infants: 0, budgetTier: 'comfort', travelStyle: 'comfort', budgetAmount: 20000,
  travelInterests: [], priorities: [],
} as never)), id, ...extra } as StoredTrip);

beforeEach(() => { localStorage.clear(); clearTrips(); vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 11, 7, 9)); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

const msg = (content: string): any => ({ id: 'm1', role: 'assistant', content, timestamp: new Date() });

describe('M36d', () => {
  it('a) negrito/itálico viram elementos; "<d>" é texto; sinal solto fica', () => {
    const { container } = render(<KinuAIProvider><KinuAIMessage message={msg('**A** _b_ *c* <d> ** solto')} /></KinuAIProvider>);
    const p = container.querySelector('p')!;
    expect([...p.querySelectorAll('strong')].map((e) => e.textContent)).toEqual(['A']);
    expect([...p.querySelectorAll('em')].map((e) => e.textContent)).toEqual(['b', 'c']);
    expect(p.textContent).toBe('A b c <d> ** solto');
    expect(p.querySelector('d')).toBeNull();
  });

  it('b) durações legíveis no painel hoje', () => {
    const itens = [['1.5h', '1h30'], ['0.5h', '30 min'], ['0.75h', '45 min'], ['2h', '2h'], ['3h', '3h'], ['45 min', '45 min'], [undefined, '']];
    const trip: any = { id: 't', destination: 'Lisboa', status: 'active', days: [{ day: 1, date: '2026-12-07',
      activities: itens.map(([d], i) => ({ id: `a${i}`, time: `1${i}:00`, name: `Item${i}`, duration: d })) }] };
    const { getAllByTestId } = render(<HojeCard trip={trip} agora={new Date()} embutido onOpen={() => {}} />);
    const li = getAllByTestId('hoje-item');
    itens.forEach(([, esperado], i) => {
      const t = li[i].textContent ?? '';
      expect(t).toContain(`Item${i}`);
      expect(t).not.toMatch(/\d\.\d+h/);
      if (esperado) expect(t).toContain(` · ${esperado}`); else expect(t).not.toContain(`Item${i} ·`);
    });
  });

  const tela = (): string => { const r = render(<MemoryRouter><KinuAIProvider><KinuAIChatTela /></KinuAIProvider></MemoryRouter>); return r.container.textContent ?? ''; };
  it('c) entrada: em curso → abertura da máquina (M43c); sem viagem → saudação antiga', async () => {
    await mk('em', { status: 'active', destination: 'Lisboa' });
    // M43c: a saudação "Você está em viagem…" deu lugar à abertura, com o mesmo fato (dia 2 de 6) e o painel.
    expect(tela()).toContain('dia 2 de 6. Seu dia de hoje:');
    cleanup(); clearTrips();
    expect(tela()).toContain('pra onde você tá indo?');
  });

  it('d) linha do voo: ativa sem sufixo; rascunho com', async () => {
    const ativa = kinuDidLines(await mk('a', { status: 'active' })).flight;
    const rasc = kinuDidLines(await mk('r', { status: 'draft' })).flight;
    expect(ativa).toContain('estimativa genérica');
    expect(ativa).not.toContain('cotação real');
    expect(rasc).toContain('estimativa genérica · cotação real na etapa Voo');
  });
});
