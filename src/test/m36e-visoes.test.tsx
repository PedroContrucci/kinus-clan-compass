/* eslint-disable @typescript-eslint/no-explicit-any */
// M36e — visões orçamento e dia. Caminho real: provider → toque/pergunta (invoke simulado) → texto na tela. Relógio simulado.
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
import { SugestoesVazio } from '@/components/ai/SugestoesVazio';
import { FinanceiroTiles } from '@/components/cockpit/FinanceiroRazao';
import { PainelResumo } from '@/components/cockpit/PainelResumo';
import { buildDraftTrip } from '@/lib/createTrip';
import { addTrip, clearTrips, getTrip, updateTrip, type StoredTrip } from '@/lib/tripStore';
import { razaoLines, razaoTotals, razaoBreakdown, linhaFinanceiro } from '@/lib/razaoLines';
import { analysisSummary } from '@/lib/cockpitLines';
import { formatTileBRL } from '@/lib/tripScope';
import { diaDoRoteiro } from '@/lib/hoje';
import { parseISO, addDays, format } from 'date-fns';

const mk = async (id: string, city: string, code: string, ida: Date, volta: Date, budget: number, extra: any = {}) =>
  addTrip({ ...(await buildDraftTrip({ originCity: 'São Paulo', originAirportCode: 'GRU', destinationCity: city, destinationAirportCode: code,
    departureDate: ida, returnDate: volta, adults: 2, children: [], infants: 0, budgetTier: 'comfort', travelStyle: 'comfort', budgetAmount: budget,
    travelInterests: [], priorities: [] } as never)), id, budget, ...extra } as StoredTrip);
const rio = () => mk('rio', 'Rio de Janeiro', 'GIG', new Date(2026, 11, 4, 12), new Date(2026, 11, 7, 12), 12000, { status: 'active' });
const lis = () => mk('lis', 'Lisboa', 'LIS', new Date(2027, 0, 10, 12), new Date(2027, 0, 15, 12), 25000, { status: 'draft', budgetSource: 'user' });

const ref: any = {};
const Host = () => { const k = useKinuAI(); ref.k = k; return <div><KinuQuickActions />{k.messages.map((m) => <KinuAIMessage key={m.id} message={m} />)}</div>; };
const abrir = () => render(<KinuAIProvider><Host /></KinuAIProvider>);
const tela = () => document.body.textContent ?? '';
const resp = (message: string, proposedActions: any[] = []) => sb.invoke.mockResolvedValue({ data: { message, proposedActions }, error: null });
const enviar = async (t: string) => { vi.setSystemTime(new Date(Date.now() + 5000)); await act(async () => { await ref.k.sendMessage(t); }); };
const ultima = () => ref.k.messages.at(-1);

beforeEach(() => { localStorage.clear(); clearTrips(); sb.invoke.mockReset(); resp('ok'); vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 11, 6, 10, 7)); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('orçamento', () => {
  it('atalho "Meu orçamento" sem modelo: texto da máquina, "consultei: orçamento" e painel', async () => {
    await rio(); abrir();
    fireEvent.click(screen.getByRole('button', { name: /Meu orçamento/ }));
    const t = getTrip('rio') as any; const { planned, confirmed } = razaoTotals(razaoLines(t));
    expect(sb.invoke).not.toHaveBeenCalled();
    expect(tela()).toContain(`${linhaFinanceiro(t)} · Disponível ${formatTileBRL(12000 - planned - confirmed)}`);
    expect(tela()).toContain('consultei: orçamento');
    expect(screen.getByTestId('painel-orcamento')).toBeTruthy();
  });
  it('mostrar_painel orcamento: frase limpa antes; números idênticos aos tiles e à linha do Painel', async () => {
    await lis(); abrir();
    await act(async () => { ref.k.chooseTrip('lis'); });
    resp('Aqui está.', [{ type: 'mostrar_painel', params: { visao: 'orcamento' } }]);
    await enviar('como está meu orçamento?');
    const t = getTrip('lis') as any; const lines = razaoLines(t);
    const { planned, confirmed } = razaoTotals(lines);
    const msgs = ref.k.messages; expect(msgs.at(-2).content).toBe('Aqui está.');
    expect(ultima().painel.visao).toBe('orcamento');
    const painel = screen.getByTestId('painel-orcamento').textContent!;
    const { container } = render(<FinanceiroTiles budget={t.budget} lines={lines} onEditBudget={() => {}} />);
    const tile = (k: string) => container.querySelector(`[data-tile="${k}"] p:last-child`)!.textContent!;
    for (const [k, rot] of [['orcamento', 'Orçamento'], ['planejado', 'Planejado (a confirmar)'], ['confirmado', 'Confirmado'], ['disponivel', 'Disponível']] as const) {
      expect(painel).toContain(rot + tile(k));
    }
    // M43a: as categorias viraram o bloco seguinte, recolhido numa linha; abrem com um toque.
    await act(async () => { fireEvent.click(within(screen.getByTestId('painel-orcamento')).getByRole('button', { name: /Por categoria/ })); });
    const aberto = screen.getByTestId('painel-orcamento').textContent!;
    for (const b of razaoBreakdown(lines, 'planned')) expect(aberto).toContain(`${b.label}R$ ${b.value.toLocaleString('pt-BR')}`);
    expect(painel).toContain(analysisSummary(t));
    const r2 = render(<PainelResumo trip={t} onNavigateTab={() => {}} />);
    expect(r2.getByTestId('painel-resumo-financeiro').textContent).toContain(linhaFinanceiro(t));
    expect(ultima().content).toContain(`Planejado R$ ${planned.toLocaleString('pt-BR')}`);
    expect(confirmed).toBe(0);
  });
  it('estourado: "Disponível" negativo igual ao tile', async () => {
    await rio(); updateTrip('rio', (t: any) => ({ ...t, budget: 3000 }));
    const t = getTrip('rio') as any; const { planned, confirmed } = razaoTotals(razaoLines(t));
    const av = 3000 - planned - confirmed; expect(av).toBeLessThan(0);
    abrir(); fireEvent.click(screen.getByRole('button', { name: /Meu orçamento/ }));
    expect(tela()).toContain(`Disponível ${formatTileBRL(av)}`);
    expect(tela()).toContain('Disponível' + formatTileBRL(av));
    expect(formatTileBRL(av).startsWith('-R$')).toBe(true);
  });
});

describe('dia', () => {
  it('dia 2 do Rio e de Lisboa: texto, itens e data = o que a aba Roteiro monta', async () => {
    await rio(); await lis(); abrir();
    for (const [id, esperaData] of [['rio', '05/12'], ['lis', '11/01']] as const) {
      await act(async () => { ref.k.chooseTrip(id); });
      resp('', [{ type: 'mostrar_painel', params: { visao: 'dia', dia: 2 } }]);
      await enviar('o que tem no dia 2?');
      const t = getTrip(id) as any; const d2 = t.days[1];
      // mesma conta de data do cabeçalho de Viagens.tsx (day.date, senão startDate + dia − 1)
      const dataRoteiro = d2.date ? parseISO(String(d2.date).slice(0, 10)) : addDays(parseISO(String(t.startDate).slice(0, 10)), d2.day - 1);
      expect(format(dataRoteiro, 'dd/MM')).toBe(esperaData);
      expect(ultima().content).toBe(`Dia 2 de ${t.days.length} · ${esperaData} · ${d2.activities.length} itens.`);
      const lis2 = [...screen.getAllByTestId('painel-dia')].at(-1)!.querySelectorAll('[data-testid="dia-item"]');
      expect(lis2.length).toBe(d2.activities.length);
      for (const a of d2.activities) expect(tela()).toContain(a.name);
      expect(ultima().painel.visao).toBe('dia');
      expect(tela()).toContain('consultei: dia');
      cleanup(); abrir();
    }
  });
  it('dia inválido, quando sem viagem em curso e dia vazio: uma frase só', async () => {
    await lis(); abrir(); await act(async () => { ref.k.chooseTrip('lis'); });
    const frase = 'Esta viagem vai do dia 1 ao dia 6. Me diga qual deles você quer ver.';
    for (const params of [{ visao: 'dia', dia: 9 }, { visao: 'dia', dia: 0 }, { visao: 'dia', quando: 'amanha' }, { visao: 'dia' }]) {
      resp('', [{ type: 'mostrar_painel', params }]); await enviar('dia?');
      expect(ultima().content).toBe(frase); expect(ultima().painel.semCaixa).toBe(true);
    }
    updateTrip('lis', (t: any) => ({ ...t, days: t.days.map((d: any) => d.day === 3 ? { ...d, activities: [] } : d) }));
    resp('', [{ type: 'mostrar_painel', params: { visao: 'dia', dia: 3 } }]); await enviar('dia 3');
    expect(ultima().content).toMatch(/^Dia 3 de 6 · \d\d\/\d\d · sem itens\.$/);
    expect(diaDoRoteiro(getTrip('lis') as any, 3)!.itens).toEqual([]);
  });
  it('amanhã/ontem resolvidos pela máquina; hoje vira a visão "hoje"; 1 item no singular', async () => {
    await rio(); abrir(); vi.setSystemTime(new Date(2026, 11, 5, 10));
    resp('', [{ type: 'mostrar_painel', params: { visao: 'dia', quando: 'amanha' } }]); await enviar('e amanhã?');
    expect(ultima().content).toMatch(/^Dia 3 de 4 · 06\/12 · \d+ itens\.$/); expect(ultima().painel.visao).toBe('dia');
    resp('', [{ type: 'mostrar_painel', params: { visao: 'dia', quando: 'ontem' } }]); await enviar('e ontem?');
    expect(ultima().content).toMatch(/^Dia 1 de 4 · 04\/12/);
    resp('', [{ type: 'mostrar_painel', params: { visao: 'dia', dia: 2 } }]); await enviar('dia 2');
    expect(ultima().painel.visao).toBe('hoje'); expect(ultima().content).toMatch(/^Hoje · dia 2 de 4/);
    expect(screen.getAllByTestId('hoje-card').length).toBeGreaterThan(0);
    vi.setSystemTime(new Date(2026, 11, 7, 10));
    resp('', [{ type: 'mostrar_painel', params: { visao: 'dia', quando: 'amanha' } }]); await enviar('amanhã?');
    expect(ultima().content).toBe('Esta viagem vai do dia 1 ao dia 4. Me diga qual deles você quer ver.');
    updateTrip('rio', (t: any) => ({ ...t, days: t.days.map((d: any) => d.day === 1 ? { ...d, activities: d.activities.slice(0, 1) } : d) }));
    resp('', [{ type: 'mostrar_painel', params: { visao: 'dia', dia: 1 } }]); await enviar('dia 1');
    expect(ultima().content).toMatch(/ · 1 item\.$/);
  });
  it('SugestoesVazio: "Meu orçamento" só com viagem dos atalhos', async () => {
    const Sv = () => { ref.k = useKinuAI(); return <SugestoesVazio onPreencher={() => {}} />; };
    render(<KinuAIProvider><Sv /></KinuAIProvider>);
    expect(tela()).not.toContain('Meu orçamento');
    cleanup(); await rio();
    render(<KinuAIProvider><Sv /></KinuAIProvider>);
    expect(tela()).toContain('Meu orçamento');
  });
});
