// M35 — cartão "Hoje": viagem no store → Início renderizado → texto na tela, relógio simulado.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
vi.mock('@/integrations/kinu-beta/client', () => ({ kinuBeta: { from: () => ({ insert: async () => ({ data: null, error: { code: '42501' } }) }), auth: { getSession: async () => ({ data: { session: null }, error: null }) } } }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u', name: 'Rachel T', email: 'r@t.dev' }, isLoading: false }) }));
vi.mock('@/contexts/KinuAIContext', () => ({ useKinuAI: () => ({ wizardPrefill: null }), tripChipLabel: (t: { destination: string }) => t.destination, NO_TRIP: 'none' }));
vi.mock('@/lib/onboarding', () => ({ readCachedPrefs: () => ({}), fetchOnboardingPrefs: async () => ({}) }));
vi.mock('@/components/shared/PlacePhoto', () => ({ PlacePhoto: () => null }));
vi.mock('@/components/shared/DestinationImage', () => ({ DestinationImage: () => null }));
vi.mock('@/components/viagens/ViagensVividas', () => ({ ViagensVividas: () => null }));
vi.mock('@/components/cla/ClaSuggestHost', () => ({ openClaSuggest: () => {} }));
vi.mock('@/pages/Viagens', () => ({ default: ({ tripId }: { tripId?: string }) => <div data-testid="viagem-aberta">{tripId}</div> }));
import Inicio from '@/pages/Inicio';
import { buildDraftTrip } from '@/lib/createTrip';
import { addTrip, clearTrips, listTrips, type StoredTrip } from '@/lib/tripStore';
import { mapaUrl } from '@/lib/hoje';
import { readFileSync } from 'node:fs';

const mk = async (status = 'active') => addTrip({ ...(await buildDraftTrip({
  originCity: 'São Paulo', originAirportCode: 'GRU', destinationCity: 'Lisboa', destinationAirportCode: 'LIS',
  departureDate: new Date(2027, 0, 10, 12), returnDate: new Date(2027, 0, 15, 12),
  adults: 2, children: [], infants: 0, budgetTier: 'comfort', travelStyle: 'comfort', budgetAmount: 20000,
  travelInterests: [], priorities: [],
} as never)), id: 'lis', status } as StoredTrip);

const em = (d: number, h: number, m = 0) => { vi.setSystemTime(new Date(2027, 0, d, h, m)); };
const linha = () => screen.getByTestId('hoje-card').querySelector('button[aria-expanded]') as HTMLElement;
const abrirLinha = () => { if (linha().getAttribute('aria-expanded') !== 'true') fireEvent.click(linha()); };
const abrir = () => render(<MemoryRouter initialEntries={['/inicio']}><Routes><Route path="/inicio" element={<Inicio />} /></Routes></MemoryRouter>);
const destaque = () => { const li = screen.getByTestId('hoje-destaque').closest('li')!; return `${within(li).getByText(/^\d\d:\d\d$/).textContent} ${li.textContent}`; };

beforeEach(() => { localStorage.clear(); clearTrips(); vi.useFakeTimers({ toFake: ['Date'] }); });
afterEach(() => vi.useRealTimers());

describe('M35 — Hoje', () => {
  it('1. 13/01 07:00 → dia 4 de 6; Próximo = 08:00', async () => {
    em(13, 7); await mk(); abrir();
    expect(linha().textContent).toMatch(/^Hoje · dia 4 de 6 · Próximo 08:00 .+/);
    expect(screen.queryAllByTestId('hoje-item')).toHaveLength(0);
    abrirLinha();
    expect(screen.getByTestId('hoje-destaque').textContent).toBe('Próximo');
    expect(destaque()).toContain('08:00');
    expect(screen.getAllByTestId('hoje-item')).toHaveLength(6);
  });
  it('2. 13/01 12:45 → Agora no almoço das 12:30', async () => {
    em(13, 12, 45); await mk(); abrir();
    expect(linha().textContent).toMatch(/Agora 12:30 /);
    abrirLinha();
    expect(screen.getByTestId('hoje-destaque').textContent).toBe('Agora');
    expect(destaque()).toContain('12:30');
  });
  it('3. 13/01 23:00 → Dia concluído', async () => {
    em(13, 23); await mk(); abrir();
    expect(linha().textContent).toBe('Hoje · dia 4 de 6 · Dia concluído▾');
    abrirLinha();
    expect(screen.queryByTestId('hoje-destaque')).toBeNull();
  });
  it('4. 10/01 08:00 → partida, 1 linha (voo), sem Mapa', async () => {
    em(10, 8); await mk(); abrir();
    expect(linha().textContent).toMatch(/^Hoje · dia 1 de 6 · /);
    abrirLinha();
    expect(screen.getByText('Partida para Lisboa')).toBeTruthy();
    const itens = screen.getAllByTestId('hoje-item');
    expect(itens).toHaveLength(1);
    expect(within(itens[0]).queryByText('Mapa')).toBeNull();
  });
  it('5. 15/01 11:00 → destaque no voo de volta', async () => {
    em(15, 11); await mk(); abrir(); abrirLinha();
    expect(destaque()).toContain('14:00');
    expect(screen.getByTestId('hoje-destaque').closest('li')!.textContent).toMatch(/oo/);
  });
  it('6. 16/01, rascunho e concluída → sem cartão', async () => {
    em(16, 9); await mk(); abrir(); expect(screen.queryByTestId('hoje-card')).toBeNull();
    document.body.innerHTML = ''; clearTrips(); em(13, 10);
    await mk('draft'); const r = abrir(); expect(screen.queryByTestId('hoje-card')).toBeNull(); r.unmount(); clearTrips();
    await mk('completed'); abrir(); expect(screen.queryByTestId('hoje-card')).toBeNull();
  });
  it('7+8. Feito grava doneAt (sobrevive à releitura), risca, avança; Desfazer apaga', async () => {
    em(13, 7); await mk(); abrir(); abrirLinha();
    const nome = within(screen.getAllByTestId('hoje-item')[0]).getByText('Fábrica Coffee Roasters').textContent!;
    fireEvent.click(screen.getByLabelText(`Marcar ${nome} como feito`));
    const feitoDe = () => listTrips()[0].days[3].activities.find((a: { name: string }) => a.name === nome) as { doneAt?: string };
    expect(feitoDe().doneAt).toMatch(/^2027-01-13T/);
    const li = screen.getAllByTestId('hoje-item')[0];
    expect(li.querySelector('.line-through')).toBeTruthy();
    expect(destaque()).toContain('09:30');
    fireEvent.click(screen.getByLabelText(`Desfazer ${nome}`));
    expect(feitoDe().doneAt).toBeUndefined();
    expect(destaque()).toContain('08:00');
  });
  it('9. link do Mapa = URL do drawer; ocultação igual', async () => {
    em(13, 7); await mk(); abrir(); abrirLinha();
    const li = screen.getAllByTestId('hoje-item')[1];
    const href = within(li).getByText('Mapa').getAttribute('href');
    expect(href).toBe('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('Castelo de São Jorge, Lisboa'));
    const drawer = readFileSync('src/components/cockpit/ActivityDetailDrawer.tsx', 'utf8');
    expect(drawer).toContain('https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${cleanName}, ${destination}`)}');
    expect(mapaUrl('Voo GRU → LIS', 'Lisboa')).toBeNull();
    expect(mapaUrl('Check-in no hotel', 'Lisboa')).toBeNull();
  });
  it('c. tocar abre os 6 itens; tocar de novo recolhe; aria-expanded', async () => {
    em(13, 7); await mk(); abrir();
    expect(linha().getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(linha());
    expect(linha().getAttribute('aria-expanded')).toBe('true');
    expect(screen.getAllByTestId('hoje-item')).toHaveLength(6);
    fireEvent.click(linha());
    expect(screen.queryAllByTestId('hoje-item')).toHaveLength(0);
  });
  it('e. estado aberto lembrado ao remontar', async () => {
    em(13, 7); await mk(); const r = abrir(); abrirLinha(); r.unmount();
    abrir();
    expect(linha().getAttribute('aria-expanded')).toBe('true');
    expect(screen.getAllByTestId('hoje-item')).toHaveLength(6);
  });
  it('relógio: recalcula a cada 60 s', async () => {
    vi.useRealTimers(); vi.useFakeTimers(); vi.setSystemTime(new Date(2027, 0, 13, 9, 29, 30));
    await mk(); abrir();
    expect(linha().textContent).toMatch(/Próximo 09:30/);
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(linha().textContent).toMatch(/Agora 09:30/);
  });
});
