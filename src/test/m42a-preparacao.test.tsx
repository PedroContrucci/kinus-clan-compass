/* eslint-disable @typescript-eslint/no-explicit-any */
// M42a — "se preparar" sem sair da conversa. Caminho real: provider → atalho ou pedido (invoke simulado) →
// texto e painel na tela. O que se prova: os números da conversa são os da aba, o toque de "feito" grava,
// e o registro de uso sai com a fonte "conversa".
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup, within } from '@testing-library/react';
const sb = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: sb.invoke } } }));
vi.mock('@/integrations/kinu-beta/client', () => ({
  kinuBeta: {
    from: () => ({ insert: async () => ({ data: null, error: null }) }),
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } }, error: null }) },
  },
}));
vi.mock('@/lib/kinuAuthHeader', () => ({ kinuAuthHeaders: async () => ({}) }));
vi.mock('@/lib/onboarding', () => ({ readCachedPrefs: () => ({}), fetchOnboardingPrefs: async () => ({}) }));
vi.mock('@/components/cla/ClaSuggestHost', () => ({ openClaSuggest: () => {} }));
import { KinuAIProvider, useKinuAI } from '@/contexts/KinuAIContext';
import { KinuAIMessage } from '@/components/ai/KinuAIMessage';
import { KinuQuickActions } from '@/components/ai/KinuQuickActions';
import { SugestoesVazio } from '@/components/ai/SugestoesVazio';
import { buildDraftTrip } from '@/lib/createTrip';
import { addTrip, clearTrips, getTrip, updateTrip, type StoredTrip } from '@/lib/tripStore';
import { prontidao } from '@/lib/roteiroBlocks';
import { destinationRules, rulesSummary, scopeChecklist } from '@/lib/tripScope';
import { VISOES, checklistVisivel } from '@/lib/visoes';
import { readEvents } from '@/lib/kinuEvents';

const mk = async (id: string, city: string, code: string, ida: Date, volta: Date, extra: any = {}) =>
  addTrip({ ...(await buildDraftTrip({ originCity: 'São Paulo', originAirportCode: 'GRU', destinationCity: city, destinationAirportCode: code,
    departureDate: ida, returnDate: volta, adults: 2, children: [], infants: 0, budgetTier: 'comfort', travelStyle: 'comfort', budgetAmount: 20000,
    travelInterests: [], priorities: [] } as never)), id, ...extra } as StoredTrip);
const rio = () => mk('rio', 'Rio de Janeiro', 'GIG', new Date(2027, 0, 18, 12), new Date(2027, 0, 21, 12), { status: 'active' });
const lis = () => mk('lis', 'Lisboa', 'LIS', new Date(2027, 1, 10, 12), new Date(2027, 1, 15, 12), { status: 'active' });

const ref: any = {};
const Host = ({ vazio = false }: { vazio?: boolean }) => {
  const k = useKinuAI(); ref.k = k;
  return <div>{vazio ? <SugestoesVazio onPreencher={() => {}} /> : <KinuQuickActions />}{k.messages.map((m) => <KinuAIMessage key={m.id} message={m} />)}</div>;
};
const abrir = (vazio = false) => render(<KinuAIProvider><Host vazio={vazio} /></KinuAIProvider>);
const tela = () => document.body.textContent ?? '';
const atalho = () => screen.getByRole('button', { name: /Minha preparação/ });
const escolher = async (id: string) => { await act(async () => { ref.k.chooseTrip(id); }); };
const linhaDaAba = (id: string) => {
  // A conta da aba Preparação, refeita aqui com as funções que a aba chama (Viagens.tsx).
  const t = getTrip(id) as any;
  const rules = destinationRules(t);
  const scoped = scopeChecklist(t.checklist || [], rules);
  const hidden = new Set(scoped.hiddenIds);
  const visiveis = scoped.items.filter((i) => !hidden.has(i.id));
  const r = prontidao(t);
  return { r, visiveis, prontos: visiveis.filter((i) => i.checked).length, gravados: (t.checklist || []).length };
};

beforeEach(() => {
  localStorage.clear(); clearTrips(); sb.invoke.mockReset();
  sb.invoke.mockResolvedValue({ data: { message: 'ok' }, error: null });
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 11, 21, 10, 0));
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('M42a — painel de preparação na conversa', () => {
  it('atalho sem modelo: texto da máquina, "consultei: preparação" e painel', async () => {
    await rio(); abrir(); await escolher('rio');
    fireEvent.click(atalho());
    expect(sb.invoke).not.toHaveBeenCalled();
    expect(tela()).toContain('consultei: preparação');
    expect(screen.getByTestId('painel-preparacao')).toBeTruthy();
    expect(ref.k.messages.at(-1).content).toBe(VISOES.preparacao.texto(VISOES.preparacao.ler(getTrip('rio'), {}, new Date())));
  });

  it('os números do texto e do painel são os da aba Preparação', async () => {
    await rio(); abrir(); await escolher('rio');
    fireEvent.click(atalho());
    const { r, visiveis, prontos } = linhaDaAba('rio');
    expect(visiveis.length).toBeGreaterThan(0);
    expect(ref.k.messages.at(-1).content).toBe(
      `Prontidão ${r.pct}% · ${r.done} de ${r.total} reservas confirmadas · Checklist: ${prontos} de ${visiveis.length} prontos.`,
    );
    expect(screen.getByTestId('prep-contador').textContent).toBe(`Checklist · ${prontos} de ${visiveis.length} prontos`);
    expect(tela()).toContain(`${r.pct}%`);
  });

  it('viagem doméstica: o que as regras do destino escondem não aparece nem conta', async () => {
    await rio(); abrir(); await escolher('rio');
    fireEvent.click(atalho());
    const { visiveis, gravados } = linhaDaAba('rio');
    expect(visiveis.length).toBeLessThan(gravados);
    expect(tela()).not.toContain('Visto ou autorização de entrada');
    expect(ref.k.messages.at(-1).content).toContain(`de ${visiveis.length} prontos`);
  });

  it('viagem internacional: o painel traz a linha de regras do destino', async () => {
    await lis(); abrir(); await escolher('lis');
    fireEvent.click(atalho());
    const resumo = rulesSummary(destinationRules(getTrip('lis') as any));
    expect(resumo).toBeTruthy();
    expect(within(screen.getByTestId('painel-preparacao')).getByText(new RegExp(resumo!.slice(0, 12).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))).toBeTruthy();
  });

  it('marcar um item no painel grava na viagem e muda o contador', async () => {
    await rio(); abrir(); await escolher('rio');
    fireEvent.click(atalho());
    const antes = linhaDaAba('rio');
    const alvo = checklistVisivel(getTrip('rio')).itens.find((i) => !i.checked)!;
    const painel = within(screen.getByTestId('painel-preparacao'));
    await act(async () => { fireEvent.click(painel.getByText(alvo.label).closest('button')!); });
    expect((getTrip('rio') as any).checklist.find((i: any) => i.id === alvo.id).checked).toBe(true);
    expect(screen.getByTestId('prep-contador').textContent).toBe(`Checklist · ${antes.prontos + 1} de ${antes.visiveis.length} prontos`);
    // O atalho tocado de novo traz o texto com o número novo.
    vi.setSystemTime(new Date(Date.now() + 5000));
    fireEvent.click(atalho());
    expect(ref.k.messages.at(-1).content).toContain(`Checklist: ${antes.prontos + 1} de ${antes.visiveis.length} prontos.`);
  });

  it('desmarcar volta o contador (o toque inverte o que está gravado)', async () => {
    await rio(); abrir(); await escolher('rio');
    fireEvent.click(atalho());
    const antes = linhaDaAba('rio');
    const alvo = checklistVisivel(getTrip('rio')).itens.find((i) => !i.checked)!;
    const botao = () => within(screen.getByTestId('painel-preparacao')).getByText(alvo.label).closest('button')!;
    await act(async () => { fireEvent.click(botao()); });
    await act(async () => { fireEvent.click(botao()); });
    expect(linhaDaAba('rio').prontos).toBe(antes.prontos);
  });

  it('pedido ao agente (mostrar_painel preparacao): frase de ligação e o mesmo painel', async () => {
    await rio(); abrir(); await escolher('rio');
    sb.invoke.mockResolvedValue({ data: { message: 'Aqui está.', proposedActions: [{ type: 'mostrar_painel', params: { visao: 'preparacao' } }] }, error: null });
    vi.setSystemTime(new Date(Date.now() + 5000));
    await act(async () => { await ref.k.sendMessage('o que falta eu fazer antes de viajar?'); });
    expect(ref.k.messages.at(-2).content).toBe('Aqui está.');
    expect(ref.k.messages.at(-1).painel.visao).toBe('preparacao');
    expect(screen.getByTestId('painel-preparacao')).toBeTruthy();
    expect(tela()).toContain('consultei: preparação');
  });

  it('registro de uso: uma vez por dia, com a fonte "conversa" e sem conteúdo', async () => {
    await rio(); abrir(); await escolher('rio');
    fireEvent.click(atalho());
    vi.setSystemTime(new Date(Date.now() + 5000));
    fireEvent.click(atalho());
    const evs = readEvents().filter((e) => e.name === 'trip.prep_opened');
    expect(evs.map((e) => e.props)).toEqual([{ trip_id: 'rio', source: 'conversa', date: '2026-12-21' }]);
  });

  it('"Abrir a preparação completa" pede a aba Preparação da mesma viagem', async () => {
    await rio(); abrir(); await escolher('rio');
    fireEvent.click(atalho());
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Abrir a preparação completa' })); });
    expect(ref.k.pendingNavigation).toMatchObject({ destino: 'preparacao', tripId: 'rio' });
  });

  it('sem viagem não há atalho; com viagem fora de curso, a conversa vazia oferece o atalho', async () => {
    const r1 = abrir();
    expect(screen.queryByRole('button', { name: /Minha preparação/ })).toBeNull();
    r1.unmount();
    await rio(); abrir(true); await escolher('rio');
    expect(screen.getByRole('button', { name: '✅ Minha preparação' })).toBeTruthy();
  });

  it('viagem sem checklist: o texto diz isso e o painel fica só com a prontidão', async () => {
    await rio(); updateTrip('rio', (t) => ({ ...t, checklist: [] }));
    abrir(); await escolher('rio');
    fireEvent.click(atalho());
    expect(ref.k.messages.at(-1).content).toContain('Esta viagem ainda não tem checklist.');
    expect(screen.getByTestId('painel-preparacao')).toBeTruthy();
    expect(screen.queryByTestId('prep-contador')).toBeNull();
  });
});
