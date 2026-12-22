/* eslint-disable @typescript-eslint/no-explicit-any */
// M43a — o painel passa a ser uma lista de blocos, e o texto da mensagem anda junto com o painel.
// O que se prova: (1) as cinco visões prontas continuam dizendo os mesmos números; (2) texto e painel
// nunca discordam depois de um toque; (3) bloco sem dado cai fora; (4) uma composição livre desenha
// blocos recolhidos, só o primeiro aberto.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup, within } from '@testing-library/react';
const sb = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: sb.invoke } } }));
vi.mock('@/lib/kinuAuthHeader', () => ({ kinuAuthHeaders: async () => ({}) }));
vi.mock('@/lib/kinuEvents', () => ({ trackEvent: () => {} }));
vi.mock('@/lib/onboarding', () => ({ readCachedPrefs: () => ({}), fetchOnboardingPrefs: async () => ({}) }));
vi.mock('@/components/cla/ClaSuggestHost', () => ({ openClaSuggest: () => {} }));
import { KinuAIProvider, useKinuAI } from '@/contexts/KinuAIContext';
import { KinuAIMessage } from '@/components/ai/KinuAIMessage';
import { KinuQuickActions } from '@/components/ai/KinuQuickActions';
import { PainelBlocos } from '@/components/ai/PainelVisao';
import { buildDraftTrip } from '@/lib/createTrip';
import { addTrip, clearTrips, getTrip, updateTrip, type StoredTrip } from '@/lib/tripStore';
import { BLOCOS, COMPOSICOES_PRONTAS, blocosComDado, ehBloco, type BlocoRef } from '@/lib/blocos';
import { VISOES, checklistVisivel, painelVivo } from '@/lib/visoes';
import { prontidao } from '@/lib/roteiroBlocks';
import { razaoBreakdown, razaoLines } from '@/lib/razaoLines';

const mk = async (id: string, city: string, code: string, ida: Date, volta: Date, extra: any = {}) =>
  addTrip({ ...(await buildDraftTrip({ originCity: 'São Paulo', originAirportCode: 'GRU', destinationCity: city, destinationAirportCode: code,
    departureDate: ida, returnDate: volta, adults: 2, children: [], infants: 0, budgetTier: 'comfort', travelStyle: 'comfort', budgetAmount: 20000,
    travelInterests: [], priorities: [] } as never)), id, ...extra } as StoredTrip);
const rio = () => mk('rio', 'Rio de Janeiro', 'GIG', new Date(2027, 0, 18, 12), new Date(2027, 0, 21, 12), { status: 'active' });
const lis = () => mk('lis', 'Lisboa', 'LIS', new Date(2027, 1, 10, 12), new Date(2027, 1, 15, 12), { status: 'active' });

const ref: any = {};
const Host = () => { const k = useKinuAI(); ref.k = k; return <div><KinuQuickActions />{k.messages.map((m) => <KinuAIMessage key={m.id} message={m} />)}</div>; };
const abrir = () => render(<KinuAIProvider><Host /></KinuAIProvider>);
const escolher = async (id: string) => { await act(async () => { ref.k.chooseTrip(id); }); };
const AGORA = new Date(2026, 11, 22, 10, 0);
const bolhas = () => Array.from(document.querySelectorAll('p.whitespace-pre-wrap')).map((p) => p.textContent ?? '');

beforeEach(() => {
  localStorage.clear(); clearTrips(); sb.invoke.mockReset();
  sb.invoke.mockResolvedValue({ data: { message: 'ok' }, error: null });
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(AGORA);
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('registro de blocos', () => {
  it('toda visão pronta é uma lista de blocos que existem', () => {
    for (const v of Object.keys(VISOES) as (keyof typeof VISOES)[]) {
      const refs = COMPOSICOES_PRONTAS[v].blocos({ dia: 1 });
      expect(refs.length).toBeGreaterThan(0);
      for (const r of refs) expect(ehBloco(r.tipo)).toBe(true);
    }
  });

  it('a linha de cada bloco sai das mesmas funções das telas', async () => {
    await lis(); const t = getTrip('lis') as any;
    const r = prontidao(t); const { itens } = checklistVisivel(t);
    expect(BLOCOS.prontidao.linha(t, { tipo: 'prontidao' }, AGORA)).toBe(`${r.pct}% · ${r.done} de ${r.total} reservas confirmadas`);
    expect(BLOCOS.checklist.linha(t, { tipo: 'checklist' }, AGORA)).toBe(`${itens.filter((i) => i.checked).length} de ${itens.length} prontos`);
    expect(BLOCOS.orcamento_resumo.linha(t, { tipo: 'orcamento_resumo' }, AGORA)).toBe(VISOES.orcamento.texto(VISOES.orcamento.ler(t, {}, AGORA)));
    expect(BLOCOS.dia.linha(t, { tipo: 'dia', dia: 2 }, AGORA)).toBe(VISOES.dia.texto(VISOES.dia.ler(t, { dia: 2 }, AGORA)));
    const cats = razaoBreakdown(razaoLines(t), 'planned').filter((c) => c.value > 0);
    expect(BLOCOS.orcamento_linhas.linha(t, { tipo: 'orcamento_linhas' }, AGORA)).toContain(`${cats.length} categorias a confirmar`);
  });

  it('bloco sem dado nesta viagem cai fora; repetido e desconhecido também', async () => {
    await rio(); const t = getTrip('rio') as any;
    const pedidos = [{ tipo: 'hoje' }, { tipo: 'checklist' }, { tipo: 'checklist' }, { tipo: 'inventado' }, { tipo: 'dia', dia: 99 }, { tipo: 'dia', dia: 1 }] as BlocoRef[];
    // hoje: 22/12 não cai na viagem de janeiro; dia 99 não existe.
    expect(blocosComDado(pedidos, t, AGORA).map((b) => `${b.tipo}${b.dia ?? ''}`)).toEqual(['checklist', 'dia1']);
  });

  it('o mesmo bloco com dias diferentes não é repetição', async () => {
    await lis(); const t = getTrip('lis') as any;
    expect(blocosComDado([{ tipo: 'dia', dia: 1 }, { tipo: 'dia', dia: 2 }], t, AGORA)).toHaveLength(2);
  });
});

describe('texto vivo', () => {
  it('marcar um item muda o texto da MESMA bolha, não só o painel', async () => {
    await rio(); abrir(); await escolher('rio');
    fireEvent.click(screen.getByRole('button', { name: /Minha preparação/ }));
    const total = checklistVisivel(getTrip('rio')).itens.length;
    expect(bolhas().at(-1)).toContain(`Checklist: 0 de ${total} prontos.`);
    const alvo = checklistVisivel(getTrip('rio')).itens.find((i) => !i.checked)!;
    await act(async () => { fireEvent.click(within(screen.getByTestId('painel-preparacao')).getByText(alvo.label).closest('button')!); });
    expect(bolhas().at(-1)).toContain(`Checklist: 1 de ${total} prontos.`);
    expect(screen.getByTestId('prep-contador').textContent).toBe(`Checklist · 1 de ${total} prontos`);
    expect(document.body.textContent).not.toContain(`Checklist: 0 de ${total} prontos.`);
  });

  it('mudança feita fora da conversa também chega ao texto', async () => {
    await rio(); abrir(); await escolher('rio');
    fireEvent.click(screen.getByRole('button', { name: /Meu orçamento/ }));
    const antes = bolhas().at(-1);
    await act(async () => { updateTrip('rio', (t) => ({ ...t, budget: 99999 })); });
    expect(bolhas().at(-1)).not.toBe(antes);
    expect(bolhas().at(-1)).toBe(painelVivo(ref.k.messages.at(-1).painel)!.texto);
  });

  it('o histórico que vai ao agente leva o texto de agora', async () => {
    await rio(); abrir(); await escolher('rio');
    fireEvent.click(screen.getByRole('button', { name: /Minha preparação/ }));
    const total = checklistVisivel(getTrip('rio')).itens.length;
    const alvo = checklistVisivel(getTrip('rio')).itens.find((i) => !i.checked)!;
    await act(async () => { fireEvent.click(within(screen.getByTestId('painel-preparacao')).getByText(alvo.label).closest('button')!); });
    vi.setSystemTime(new Date(AGORA.getTime() + 5000));
    await act(async () => { await ref.k.sendMessage('e agora?'); });
    const corpo = JSON.stringify(sb.invoke.mock.calls.at(-1)![1].body);
    expect(corpo).toContain(`Checklist: 1 de ${total} prontos.`);
    expect(corpo).not.toContain(`Checklist: 0 de ${total} prontos.`);
  });

  it('se a viagem sumiu, a bolha fica com o texto que tinha', async () => {
    await rio(); abrir(); await escolher('rio');
    fireEvent.click(screen.getByRole('button', { name: /Meu orçamento/ }));
    const antes = bolhas().at(-1);
    await act(async () => { clearTrips(); });
    expect(bolhas().at(-1)).toBe(antes);
  });
});

describe('visões prontas pelo novo motor', () => {
  it('preparação: sem a caixa de prontidão repetida; o percentual segue no texto', async () => {
    await rio(); abrir(); await escolher('rio');
    fireEvent.click(screen.getByRole('button', { name: /Minha preparação/ }));
    const painel = screen.getByTestId('painel-preparacao');
    expect(painel.textContent).not.toContain('voo, hotel e o que exige reserva');
    expect(bolhas().at(-1)).toContain(`Prontidão ${prontidao(getTrip('rio')).pct}%`);
    expect(within(painel).getByTestId('bloco-checklist')).toBeTruthy();
  });

  it('orçamento: os quatro números abertos; as categorias numa linha recolhida que abre com um toque', async () => {
    await lis(); abrir(); await escolher('lis');
    fireEvent.click(screen.getByRole('button', { name: /Meu orçamento/ }));
    const painel = within(screen.getByTestId('painel-orcamento'));
    expect(painel.getByTestId('bloco-orcamento_resumo')).toBeTruthy();
    expect(painel.queryByTestId('bloco-orcamento_linhas')).toBeNull();
    const linha = painel.getByRole('button', { name: /Por categoria/ });
    expect(linha.getAttribute('aria-expanded')).toBe('false');
    await act(async () => { fireEvent.click(linha); });
    expect(painel.getByTestId('bloco-orcamento_linhas')).toBeTruthy();
  });

  it('voo e dia: um bloco só, aberto e sem cabeçalho', async () => {
    await lis(); abrir(); await escolher('lis');
    sb.invoke.mockResolvedValue({ data: { message: 'Aqui.', proposedActions: [{ type: 'mostrar_painel', params: { visao: 'dia', dia: 2 } }] }, error: null });
    vi.setSystemTime(new Date(AGORA.getTime() + 5000));
    await act(async () => { await ref.k.sendMessage('como é meu segundo dia?'); });
    const painel = within(screen.getByTestId('painel-dia'));
    expect(painel.getByTestId('bloco-dia')).toBeTruthy();
    expect(painel.queryByTestId('bloco-linha-dia')).toBeNull();
  });
});

describe('composição livre (o que a M43b vai acionar)', () => {
  it('todos com cabeçalho; só o primeiro aberto; a linha de cada um é a do registro', async () => {
    await lis(); const t = getTrip('lis') as any;
    render(<PainelBlocos tripId="lis" agora={AGORA} blocos={[{ tipo: 'orcamento_resumo' }, { tipo: 'prontidao' }, { tipo: 'dia', dia: 1 }]} />);
    const painel = within(screen.getByTestId('painel-composto'));
    expect(painel.getByTestId('bloco-linha-orcamento_resumo').querySelector('button')!.getAttribute('aria-expanded')).toBe('true');
    expect(painel.getByTestId('bloco-linha-dia').querySelector('button')!.getAttribute('aria-expanded')).toBe('false');
    expect(painel.getByTestId('bloco-orcamento_resumo')).toBeTruthy();
    expect(painel.queryByTestId('bloco-dia')).toBeNull();
    // Aberto, o cabeçalho não repete a linha que o corpo já mostra; recolhido, mostra.
    expect(painel.getByTestId('bloco-linha-orcamento_resumo').querySelector('button')!.textContent).not.toContain('Disponível');
    expect(painel.getByTestId('bloco-linha-dia').querySelector('button')!.textContent).toContain(BLOCOS.dia.linha(t, { tipo: 'dia', dia: 1 }, AGORA)!);
    expect(painel.getByTestId('bloco-linha-prontidao').textContent).toContain(BLOCOS.prontidao.linha(t, { tipo: 'prontidao' }, AGORA)!);
  });

  it('checklist fora do primeiro lugar chega recolhido, com a contagem na linha, e abre com um toque', async () => {
    await lis(); const t = getTrip('lis') as any;
    render(<PainelBlocos tripId="lis" agora={AGORA} blocos={[{ tipo: 'orcamento_resumo' }, { tipo: 'checklist' }]} />);
    const painel = within(screen.getByTestId('painel-composto'));
    const linha = painel.getByTestId('bloco-linha-checklist');
    expect(linha.textContent).toContain(BLOCOS.checklist.linha(t, { tipo: 'checklist' }, AGORA)!);
    expect(painel.queryByTestId('bloco-checklist')).toBeNull();
    await act(async () => { fireEvent.click(linha.querySelector('button')!); });
    expect(painel.getByTestId('bloco-checklist')).toBeTruthy();
    // Com cabeçalho, a contagem não se repete dentro do corpo.
    expect(painel.queryByTestId('prep-contador')).toBeNull();
  });

  it('uma linha solta em primeiro lugar não rouba a abertura do bloco seguinte', async () => {
    await lis();
    render(<PainelBlocos tripId="lis" agora={AGORA} blocos={[{ tipo: 'prontidao' }, { tipo: 'orcamento_resumo' }]} />);
    expect(screen.getByTestId('bloco-linha-orcamento_resumo').querySelector('button')!.getAttribute('aria-expanded')).toBe('true');
  });

  it('"sem cabeçalho" só vale em composição pronta: numa livre o pedido é ignorado', async () => {
    await lis();
    render(<PainelBlocos tripId="lis" agora={AGORA} blocos={[{ tipo: 'orcamento_resumo' }, { tipo: 'checklist', semCabecalho: true }]} />);
    expect(screen.getByTestId('bloco-linha-checklist')).toBeTruthy();
    expect(screen.queryByTestId('bloco-checklist')).toBeNull();
  });

  it('bloco que é só uma linha não tem o que abrir', async () => {
    await lis();
    render(<PainelBlocos tripId="lis" agora={AGORA} blocos={[{ tipo: 'prontidao' }]} />);
    const botao = screen.getByTestId('bloco-linha-prontidao').querySelector('button')!;
    expect(botao.disabled).toBe(true);
    expect(botao.getAttribute('aria-expanded')).toBeNull();
  });

  it('composição vazia ou só com bloco sem dado não quebra a tela', async () => {
    await rio();
    render(<PainelBlocos tripId="rio" agora={AGORA} blocos={[{ tipo: 'hoje' }, { tipo: 'inventado' } as any]} />);
    expect(screen.getByTestId('painel-composto').children).toHaveLength(0);
  });

  it('viagem que não existe: nada é desenhado', () => {
    const r = render(<PainelBlocos tripId="nao-existe" agora={AGORA} blocos={[{ tipo: 'prontidao' }]} />);
    expect(r.container.textContent).toBe('');
  });
});
