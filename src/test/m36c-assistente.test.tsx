// M36c — modo assistente em tela inteira. Caminho real: App → rota → tela → toque → texto. Relógio simulado.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const auth = vi.hoisted(() => ({ logado: true }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: vi.fn(async () => ({ data: null, error: null })) }, auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } } }));
vi.mock('@/integrations/kinu-beta/client', () => ({ kinuBeta: { from: () => ({ insert: async () => ({ error: null }), select: () => ({ eq: async () => ({ data: [], error: null }) }) }), auth: { getSession: async () => ({ data: { session: null }, error: null }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) }, functions: { invoke: async () => ({ data: null, error: null }) } } }));
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: auth.logado ? { id: 'u1', name: 'T', email: 't@t.dev' } : null, isAuthenticated: auth.logado, isLoading: false, signIn: vi.fn(), signUp: vi.fn(), signInWithGoogle: vi.fn(), resetPassword: vi.fn() }),
}));
vi.mock('@/lib/kinuAuthHeader', () => ({ kinuAuthHeaders: async () => ({}) }));
vi.mock('@/lib/kinuEvents', () => ({ trackEvent: () => {} }));
vi.mock('@/lib/onboarding', () => ({ readCachedPrefs: () => ({}), fetchOnboardingPrefs: async () => ({}) }));
vi.mock('@/lib/tripEvents', async (o) => ({ ...(await o<Record<string, unknown>>()), startTripCompletion: () => {} }));
vi.mock('@/lib/tripSync', () => ({ startTripSync: () => {} }));
vi.mock('@/lib/tripAdoption', () => ({ startTripAdoption: () => {} }));
vi.mock('@/lib/tripHydration', () => ({ startTripHydration: () => {} }));
vi.mock('@/lib/achievementEngine', () => ({ startAchievements: () => {} }));
vi.mock('@/components/cla/ClaSuggestHost', () => ({ ClaSuggestHost: () => null, openClaSuggest: () => {} }));
vi.mock('@/components/conquistas/AchievementCelebration', () => ({ AchievementCelebration: () => null }));
vi.mock('@/components/shared/TripAdoptionDialog', () => ({ TripAdoptionDialog: () => null }));
vi.mock('@/components/shared/PlacePhoto', () => ({ PlacePhoto: () => null }));
vi.mock('@/components/shared/DestinationImage', () => ({ DestinationImage: () => null }));
vi.mock('@/components/viagens/ViagensVividas', () => ({ ViagensVividas: () => null }));
vi.mock('@/pages/Viagens', () => ({ default: () => <div /> }));

import App from '@/App';
import { buildDraftTrip } from '@/lib/createTrip';
import { addTrip, clearTrips, type StoredTrip } from '@/lib/tripStore';
import { lerModo, gravarModo } from '@/lib/modoApp';

const mk = async (id: string, extra: Record<string, unknown> = {}) => addTrip({ ...(await buildDraftTrip({
  originCity: 'São Paulo', originAirportCode: 'GRU', destinationCity: 'Rio de Janeiro', destinationAirportCode: 'GIG',
  departureDate: new Date(2026, 11, 4, 12), returnDate: new Date(2026, 11, 7, 12),
  adults: 2, children: [], infants: 0, budgetTier: 'comfort', travelStyle: 'comfort', budgetAmount: 20000,
  travelInterests: [], priorities: [],
} as never)), id, status: 'active', ...extra } as StoredTrip);

const ir = (path: string) => { window.history.pushState({}, '', path); return render(<App />); };
const tela = () => document.body.textContent ?? '';
const botao = (re: RegExp) => screen.getByRole('button', { name: re });
const caminho = () => window.location.pathname;

beforeEach(() => { Element.prototype.scrollIntoView = vi.fn(); localStorage.clear(); clearTrips(); auth.logado = true; vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 11, 4, 9)); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('M36c', () => {
  it('a. entrada: modo assistente → login logado cai em /assistente em tela inteira, sem barra de abas', async () => {
    gravarModo('assistente'); ir('/');
    await waitFor(() => expect(caminho()).toBe('/assistente'));
    const t = screen.getByTestId('assistente-tela');
    expect(t.className).toMatch(/h-\[100dvh\]/);
    expect(screen.queryByRole('button', { name: /^Início$|Perfil/ })).toBeNull();
    expect(screen.queryByTestId('hoje-card')).toBeNull();
  });

  it('b. sem escolha: entrada cai no Início como hoje', async () => {
    expect(lerModo()).toBe('classico'); ir('/');
    await waitFor(() => expect(caminho()).toBe('/inicio'));
    expect(screen.queryByTestId('assistente-tela')).toBeNull();
  });

  it('c. /assistente sem login → "/"', async () => {
    auth.logado = false; ir('/assistente');
    await waitFor(() => expect(caminho()).toBe('/'));
  });

  it('d. em /assistente: sem botão flutuante do chat, sem folha, sem aba Feedback; Feedback no cabeçalho abre o mesmo formulário', async () => {
    gravarModo('assistente'); ir('/assistente');
    expect(screen.queryByLabelText('Enviar feedback')).toBeNull();
    expect(document.querySelectorAll('textarea')).toHaveLength(1);
    expect(screen.queryByText('Modo assistente')).toBeNull();
    fireEvent.click(botao(/^Feedback$/));
    expect(await screen.findByText(/Feedback Beta/)).toBeTruthy();
  });

  it('e. troca nos dois sentidos mantém a conversa (mesmo provider) e navega junto', async () => {
    gravarModo('assistente'); ir('/assistente');
    const campo = screen.getByPlaceholderText(/Pergunte qualquer coisa/) as HTMLTextAreaElement;
    expect(document.activeElement).not.toBe(campo); // sem foco automático
    fireEvent.change(campo, { target: { value: 'oi KINU' } });
    fireEvent.submit(campo.closest('form')!);
    await waitFor(() => expect(tela()).toContain('oi KINU'));
    fireEvent.click(botao(/Modo clássico/));
    await waitFor(() => expect(caminho()).toBe('/inicio'));
    expect(lerModo()).toBe('classico');
    expect(screen.queryByText('Voltar ao assistente')).toBeNull();
  });

  it('f. clássico → "Modo assistente" no cabeçalho da folha leva à tela e preserva a conversa', async () => {
    ir('/inicio');
    fireEvent.click(document.querySelector('button.fixed.rounded-full') as HTMLElement);
    const campo = await screen.findByPlaceholderText(/Pergunte qualquer coisa/);
    fireEvent.change(campo, { target: { value: 'mensagem da folha' } });
    fireEvent.submit(campo.closest('form')!);
    await waitFor(() => expect(tela()).toContain('mensagem da folha'));
    fireEvent.click(botao(/Modo assistente/));
    await waitFor(() => expect(caminho()).toBe('/assistente'));
    expect(lerModo()).toBe('assistente');
    expect(within(screen.getByTestId('assistente-tela')).getByText('mensagem da folha')).toBeTruthy();
  });

  it('g. conversa vazia SEM viagem em curso: "Quero um roteiro" e "Tenho um roteiro pronto" só preenchem', async () => {
    gravarModo('assistente'); ir('/assistente');
    const campo = screen.getByPlaceholderText(/Pergunte qualquer coisa/) as HTMLTextAreaElement;
    fireEvent.click(botao(/Quero um roteiro/));
    expect(campo.value).toBe('Quero um roteiro para ');
    fireEvent.click(botao(/Tenho um roteiro pronto/));
    expect(campo.value).toBe('Tenho um roteiro pronto. Segue: ');
    expect(tela()).not.toContain('consultei');
    expect(screen.queryByRole('button', { name: /Meu dia de hoje/ })).toBeNull();
  });

  it('h. COM viagem em curso hoje o assistente já abre nela (M43c): painel de abertura com o dia de hoje aberto, e os atalhos na fila', async () => {
    await mk('rio'); gravarModo('assistente');
    ir('/assistente');
    // M43c: em vez da conversa vazia com quatro botões, a abertura montada por regra — sem modelo.
    const abertura = await screen.findByTestId('painel-abertura');
    expect(screen.queryByTestId('sugestoes-vazio')).toBeNull();
    expect(within(abertura).getByTestId('hoje-card')).toBeTruthy();
    expect(tela()).toContain('Seu dia de hoje:');
    const nomes = within(screen.getByTestId('atalhos')).getAllByRole('button').map((b) => b.textContent);
    expect(nomes.slice(0, 4)).toEqual(['📍Meu dia de hoje', '✈️Meu voo', '💰Meu orçamento', '✅Minha preparação']);
  });

  it('i. "Voltar ao assistente": só em tela clássica com modo assistente; à esquerda, acima da barra de abas', async () => {
    gravarModo('assistente'); ir('/inicio');
    const b = botao(/Voltar ao assistente/);
    expect(b.className).toMatch(/left-4/);
    expect(b.className).toMatch(/bottom-\[calc\(5\.5rem/);
    expect(b.className).not.toMatch(/right-/);
    fireEvent.click(b);
    await waitFor(() => expect(caminho()).toBe('/assistente'));
    expect(screen.queryByText('Voltar ao assistente')).toBeNull();
    cleanup(); gravarModo('classico'); ir('/inicio');
    expect(screen.queryByText('Voltar ao assistente')).toBeNull();
  });

  it('j. HojeCard: nome em no máximo 2 linhas (line-clamp-2), etiqueta ACIMA do nome, botões à direita', async () => {
    // jsdom não calcula layout: mede a estrutura/classe, não os pixels.
    const src = readFileSync(resolve(__dirname, '../components/hoje/HojeCard.tsx'), 'utf8');
    expect(src).toMatch(/line-clamp-2/);
    expect(src.indexOf('hoje-destaque')).toBeLessThan(src.indexOf('line-clamp-2'));
    expect(src.indexOf('line-clamp-2')).toBeLessThan(src.indexOf('>Mapa<'));
  });
});
