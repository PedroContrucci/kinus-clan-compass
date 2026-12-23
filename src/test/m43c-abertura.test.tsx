/* eslint-disable @typescript-eslint/no-explicit-any */
// M43c — a entrada do modo assistente. O que os prints de 22/12 mostraram: tela em branco para quem tem
// viagem, escolha da viagem só digitando (pergunta paga), atalhos ocupando mais tela que a conversa e
// duas verdades sobre reserva. O que se prova aqui: uma viagem → o assistente abre nela, sem modelo;
// duas → oferece a escolha e não assume; a abertura muda com a fase; a categoria "Reservas" saiu do checklist.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup, within, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
const sb = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: sb.invoke } } }));
vi.mock('@/lib/kinuAuthHeader', () => ({ kinuAuthHeaders: async () => ({}) }));
vi.mock('@/lib/kinuEvents', () => ({ trackEvent: () => {} }));
vi.mock('@/lib/onboarding', () => ({ readCachedPrefs: () => ({}), fetchOnboardingPrefs: async () => ({}) }));
vi.mock('@/components/cla/ClaSuggestHost', () => ({ openClaSuggest: () => {} }));
import { KinuAIProvider, useKinuAI } from '@/contexts/KinuAIContext';
import { KinuAIChatTela } from '@/components/ai/KinuAIChatTela';
import { buildDraftTrip } from '@/lib/createTrip';
import { addTrip, clearTrips, getTrip, listTrips, type StoredTrip } from '@/lib/tripStore';
import { composicaoDeAbertura, faseDaViagem, tituloDeAbertura } from '@/lib/blocos';
import { checklistVisivel, viagemDosAtalhos, viagemUnica } from '@/lib/visoes';
import { tripContextFromTrip } from '@/lib/tripContext';

const mk = async (id: string, city: string, code: string, ida: Date, volta: Date, extra: any = {}) =>
  addTrip({ ...(await buildDraftTrip({ originCity: 'São Paulo', originAirportCode: 'GRU', destinationCity: city, destinationAirportCode: code,
    departureDate: ida, returnDate: volta, adults: 2, children: [], infants: 0, budgetTier: 'comfort', travelStyle: 'comfort', budgetAmount: 20000,
    travelInterests: [], priorities: [] } as never)), id, ...extra } as StoredTrip);
const rio = (extra: any = {}) => mk('rio', 'Rio de Janeiro', 'GIG', new Date(2027, 0, 18, 12), new Date(2027, 0, 21, 12), { status: 'active', ...extra });
const lis = (extra: any = {}) => mk('lis', 'Lisboa', 'LIS', new Date(2027, 1, 10, 12), new Date(2027, 1, 15, 12), { status: 'active', ...extra });

const AGORA = new Date(2026, 11, 22, 10, 0);
const ref: any = {};
const Sonda = () => { ref.k = useKinuAI(); return null; };
const abrirTela = () => render(<MemoryRouter><KinuAIProvider><Sonda /><KinuAIChatTela /></KinuAIProvider></MemoryRouter>);
const tela = () => document.body.textContent ?? '';

beforeEach(() => {
  localStorage.clear(); clearTrips(); sb.invoke.mockReset();
  sb.invoke.mockResolvedValue({ data: { message: 'ok' }, error: null });
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(AGORA);
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('de qual viagem se fala', () => {
  it('nenhuma → ninguém; uma só → ela, ativa ou rascunho; duas → não assume', async () => {
    expect(viagemUnica(listTrips(), AGORA)).toBeNull();
    await rio();
    expect(viagemUnica(listTrips(), AGORA)?.id).toBe('rio');
    await lis({ status: 'draft' });
    expect(viagemUnica(listTrips(), AGORA)).toBeNull();
    clearTrips(); await lis({ status: 'draft' });
    expect(viagemUnica(listTrips(), AGORA)?.id).toBe('lis');
  });

  it('viagem encerrada não conta', async () => {
    await rio(); await mk('velha', 'Salvador', 'SSA', new Date(2026, 9, 1, 12), new Date(2026, 9, 5, 12), { status: 'active' });
    expect(viagemUnica(listTrips(), AGORA)?.id).toBe('rio');
  });

  it('a escolhida na conversa e a em curso hoje continuam valendo antes da "única"', async () => {
    await rio(); await lis();
    expect(viagemDosAtalhos({}, listTrips(), AGORA)).toBeNull();
    expect(viagemDosAtalhos({ escolhida: 'lis' }, listTrips(), AGORA)?.id).toBe('lis');
    expect(viagemDosAtalhos({}, listTrips(), new Date(2027, 0, 19, 10))?.id).toBe('rio');
  });
});

describe('abertura por regra', () => {
  it('antes da viagem: destino, datas e quanto falta; blocos do que há para resolver', async () => {
    await rio(); const t = getTrip('rio');
    expect(faseDaViagem(t, AGORA)).toBe('antes');
    expect(tituloDeAbertura(t, AGORA)).toBe('Rio de Janeiro · 18–21/jan · faltam 27 dias. O que falta resolver:');
    expect(tituloDeAbertura(t, new Date(2027, 0, 17, 9))).toBe('Rio de Janeiro · 18–21/jan · é amanhã. O que falta resolver:');
    expect(composicaoDeAbertura(t, AGORA).map((b) => b.tipo).slice(0, 3)).toEqual(['prontidao', 'checklist', 'orcamento_resumo']);
  });

  it('durante: o dia de hoje vem primeiro', async () => {
    await rio(); const t = getTrip('rio'); const dia2 = new Date(2027, 0, 19, 10);
    expect(faseDaViagem(t, dia2)).toBe('durante');
    expect(tituloDeAbertura(t, dia2)).toBe('Rio de Janeiro · 18–21/jan · dia 2 de 4. Seu dia de hoje:');
    expect(composicaoDeAbertura(t, dia2)[0].tipo).toBe('hoje');
  });

  it('depois: viagem encerrada; rascunho com a data de hoje dentro continua "antes"', async () => {
    await rio(); const t = getTrip('rio');
    expect(tituloDeAbertura(t, new Date(2027, 1, 1, 10))).toBe('Rio de Janeiro · 18–21/jan · viagem encerrada.');
    clearTrips(); await rio({ status: 'draft' });
    expect(faseDaViagem(getTrip('rio'), new Date(2027, 0, 19, 10))).toBe('antes');
  });
});

describe('a tela do modo assistente', () => {
  it('uma viagem: abre nela sozinho, com a abertura da máquina, sem chamar o modelo', async () => {
    await rio(); abrirTela();
    const abertura = await screen.findByTestId('painel-abertura');
    expect(sb.invoke).not.toHaveBeenCalled();
    expect(tela()).toContain('Rio de Janeiro · 18–21/jan · faltam 27 dias. O que falta resolver:');
    expect(tela()).toContain('consultei: prontidão · checklist · orçamento');
    expect(screen.queryByTestId('sugestoes-vazio')).toBeNull();
    expect(ref.k.chosenTripId).toBe('rio');
    expect(ref.k.messages).toHaveLength(1);
    // Antes da viagem tudo chega recolhido: quatro linhas, para caber num olhar.
    for (const b of within(abertura).getAllByRole('button')) expect(b.getAttribute('aria-expanded')).not.toBe('true');
  });

  it('a pergunta digitada depois já leva a viagem, sem a pessoa ter dito qual', async () => {
    await rio(); abrirTela();
    await screen.findByTestId('painel-abertura');
    vi.setSystemTime(new Date(AGORA.getTime() + 5000));
    await act(async () => { await ref.k.sendMessage('o que falta?'); });
    const corpo = sb.invoke.mock.calls.at(-1)![1].body;
    // O contexto da viagem vai no pedido (antes só ia depois de a pessoa escolher ou digitar qual era).
    expect(corpo.context?.destination).toBe('Rio de Janeiro');
    expect(corpo.context?.tripId).toBe('rio');
    // E o agente recebe, no histórico, o que a pessoa está vendo na abertura.
    expect(JSON.stringify(corpo.history)).toContain('O que falta resolver:');
  });

  it('marcar um item na abertura muda a linha do checklist', async () => {
    await rio(); abrirTela();
    const abertura = within(await screen.findByTestId('painel-abertura'));
    const total = checklistVisivel(getTrip('rio')).itens.length;
    const linha = abertura.getByTestId('bloco-linha-checklist');
    expect(linha.textContent).toContain(`0 de ${total} prontos`);
    await act(async () => { fireEvent.click(linha.querySelector('button')!); });
    const alvo = checklistVisivel(getTrip('rio')).itens[0];
    await act(async () => { fireEvent.click(abertura.getByText(alvo.label).closest('button')!); });
    await act(async () => { fireEvent.click(abertura.getByTestId('bloco-linha-checklist').querySelector('button')!); });
    expect(abertura.getByTestId('bloco-linha-checklist').textContent).toContain(`1 de ${total} prontos`);
  });

  it('duas viagens: não assume; um toque escolhe, e a conversa abre com a abertura dela', async () => {
    await rio(); await lis(); abrirTela();
    const s = within(await screen.findByTestId('sugestoes-vazio'));
    expect(screen.queryByTestId('painel-abertura')).toBeNull();
    expect(ref.k.chosenTripId).toBeNull();
    await act(async () => { fireEvent.click(s.getByRole('button', { name: /Lisboa 10–15\/fev/ })); });
    expect(await screen.findByTestId('painel-abertura')).toBeTruthy();
    expect(ref.k.chosenTripId).toBe('lis');
    expect(tela()).toContain('Lisboa · 10–15/fev');
    expect(tela()).not.toContain('Beleza —');
    expect(sb.invoke).not.toHaveBeenCalled();
  });

  it('sem viagem: as duas portas de sempre', async () => {
    abrirTela();
    const s = within(await screen.findByTestId('sugestoes-vazio'));
    expect(s.getAllByRole('button').map((b) => b.textContent)).toEqual(['🧭 Quero um roteiro', '📋 Tenho um roteiro pronto']);
  });

  it('limpar a conversa volta para a abertura, com uma mensagem só', async () => {
    await rio(); abrirTela();
    await screen.findByTestId('painel-abertura');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Limpar conversa' })); });
    await waitFor(() => expect(ref.k.messages).toHaveLength(1));
    expect(screen.getByTestId('painel-abertura')).toBeTruthy();
  });

  it('durante a viagem: a abertura traz o dia de hoje aberto', async () => {
    await rio(); vi.setSystemTime(new Date(2027, 0, 19, 10)); abrirTela();
    const abertura = within(await screen.findByTestId('painel-abertura'));
    expect(abertura.getByTestId('bloco-linha-hoje').querySelector('button')!.getAttribute('aria-expanded')).toBe('true');
    expect(abertura.getByTestId('hoje-card')).toBeTruthy();
  });
});

describe('atalhos', () => {
  it('uma linha só, rolável; um traço separa os que abrem painel dos que perguntam ao agente', async () => {
    await rio(); abrirTela();
    await screen.findByTestId('painel-abertura');
    const fila = screen.getByTestId('atalhos');
    expect(fila.className).toContain('flex-nowrap');
    expect(fila.className).toContain('overflow-x-auto');
    expect(fila.className).not.toContain('flex-wrap');
    const filhos = Array.from(fila.children);
    const traco = filhos.findIndex((el) => el.tagName === 'SPAN');
    expect(filhos.slice(0, traco).map((el) => el.textContent)).toEqual(['✈️Meu voo', '💰Meu orçamento', '✅Minha preparação']);
    expect(filhos.slice(traco + 1).length).toBeGreaterThan(0);
    for (const b of within(fila).getAllByRole('button')) expect(b.className).toContain('shrink-0');
  });
});

describe('reserva tem uma verdade só (decisão 2B)', () => {
  it('a categoria "Reservas" não aparece no checklist nem entra na conta', async () => {
    await rio(); const t = getTrip('rio') as any;
    const { itens } = checklistVisivel(t);
    expect(t.checklist.some((i: any) => i.category === 'reservas')).toBe(true); // o dado gravado não muda
    expect(itens.some((i) => i.category === 'reservas')).toBe(false);
    expect(itens.map((i) => i.label)).not.toContain('Voo confirmado');
    expect(itens).toHaveLength(6);
  });

  it('o percentual que vai ao agente é o do checklist à vista', async () => {
    await rio(); const t = getTrip('rio') as any;
    // marca à mão as quatro "reservas" gravadas: não pode mexer no percentual, porque elas não contam mais
    t.checklist.filter((i: any) => i.category === 'reservas').forEach((i: any) => { i.checked = true; });
    expect(tripContextFromTrip(t, undefined, AGORA)?.checklistProgress).toBe(0);
    checklistVisivel(t).itens.slice(0, 3).forEach((v) => { t.checklist.find((i: any) => i.id === v.id).checked = true; });
    expect(tripContextFromTrip(t, undefined, AGORA)?.checklistProgress).toBe(50);
  });
});
