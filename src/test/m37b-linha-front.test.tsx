/* eslint-disable @typescript-eslint/no-explicit-any */
// M37b — a linha "não verificado pelo KINU" no front. Caminho real: provider → invoke simulado → tela.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, act, cleanup } from '@testing-library/react';
const sb = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: sb.invoke } } }));
vi.mock('@/lib/kinuAuthHeader', () => ({ kinuAuthHeaders: async () => ({}) }));
vi.mock('@/lib/kinuEvents', () => ({ trackEvent: () => {} }));
vi.mock('@/lib/onboarding', () => ({ readCachedPrefs: () => ({}), fetchOnboardingPrefs: async () => ({}) }));
vi.mock('@/components/cla/ClaSuggestHost', () => ({ openClaSuggest: () => {} }));
import { KinuAIProvider, useKinuAI } from '@/contexts/KinuAIContext';
import { KinuAIMessage } from '@/components/ai/KinuAIMessage';
import { linhaNaoVerificado } from '@/types/kinuAI';

const ref: any = {};
const Host = () => { const k = useKinuAI(); ref.k = k; return <div>{k.messages.map((m) => <KinuAIMessage key={m.id} message={m} />)}</div>; };
const tela = () => document.body.textContent ?? '';
const enviar = async (t: string) => { await act(async () => { await ref.k.sendMessage(t); }); };
beforeEach(() => { localStorage.clear(); sb.invoke.mockReset(); });
afterEach(() => cleanup());

describe('M37b — front', () => {
  it('texto da linha: lista, sem ponto final, " e mais N" quando passa de 5', () => {
    expect(linhaNaoVerificado(['Galeão', 'GIG'])).toBe('não verificado pelo KINU: Galeão, GIG');
    expect(linhaNaoVerificado(['a1', 'b1', 'c1', 'd1', 'e1'], 3)).toBe('não verificado pelo KINU: a1, b1, c1, d1, e1 e mais 3');
    expect(linhaNaoVerificado([])).toBeNull();
    expect(linhaNaoVerificado(undefined)).toBeNull();
  });

  it('com naoVerificados: linha embaixo da resposta; sem o campo: nenhuma linha', async () => {
    sb.invoke.mockResolvedValue({ data: { message: 'Tem o Galeão (GIG).', proposedActions: [], naoVerificados: ['Galeão', 'GIG'] }, error: null });
    render(<KinuAIProvider><Host /></KinuAIProvider>);
    await enviar('aeroporto?');
    expect(tela()).toContain('não verificado pelo KINU: Galeão, GIG');
    expect(tela()).not.toContain('não verificado pelo KINU: Galeão, GIG.');
    sb.invoke.mockResolvedValue({ data: { message: 'Tudo certo.', proposedActions: [] }, error: null });
    await enviar('e agora?');
    expect((tela().match(/não verificado pelo KINU/g) ?? []).length).toBe(1);
  });

  it('o campo NÃO vai ao histórico enviado ao modelo (só role e content)', async () => {
    sb.invoke.mockResolvedValue({ data: { message: 'Tem o Galeão.', proposedActions: [], naoVerificados: ['Galeão'], naoVerificadosMais: 2 }, error: null });
    render(<KinuAIProvider><Host /></KinuAIProvider>);
    await enviar('aeroporto?');
    sb.invoke.mockResolvedValue({ data: { message: 'ok', proposedActions: [] }, error: null });
    await enviar('e depois?');
    const body = sb.invoke.mock.calls.at(-1)![1].body;
    expect(body.history.length).toBeGreaterThan(0);
    for (const h of body.history) expect(Object.keys(h).sort()).toEqual(['content', 'role']);
    expect(JSON.stringify(body)).not.toContain('naoVerificados');
    expect(JSON.stringify(body)).not.toContain('não verificado pelo KINU');
  });

  it('lixo no campo é descartado (não-string, vazio, >5)', async () => {
    sb.invoke.mockResolvedValue({ data: { message: 'x', proposedActions: [], naoVerificados: [1, '', 'A1', 'B1', 'C1', 'D1', 'E1', 'F1'] }, error: null });
    render(<KinuAIProvider><Host /></KinuAIProvider>);
    await enviar('oi');
    expect(tela()).toContain('não verificado pelo KINU: A1, B1, C1, D1, E1');
    expect(tela()).not.toContain('F1');
  });
});
