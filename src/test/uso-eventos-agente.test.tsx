// "Perguntou ao agente" — a ligação de verdade: provedor do chat → sendMessage → anel de eventos.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, act, cleanup } from '@testing-library/react';
import { useEffect } from 'react';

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

const { KinuAIProvider, useKinuAI } = await import('@/contexts/KinuAIContext');
const { readEvents } = await import('@/lib/kinuEvents');
const { clearTrips } = await import('@/lib/tripStore');

type Ctx = ReturnType<typeof useKinuAI>;
const mount = () => {
  const ref: { current: Ctx | null } = { current: null };
  const Probe = () => { const c = useKinuAI(); useEffect(() => { ref.current = c; }); return null; };
  render(<KinuAIProvider><Probe /></KinuAIProvider>);
  return ref;
};
const perguntas = () => readEvents().filter((e) => e.name === 'kinu_ai.asked');

beforeEach(() => { localStorage.clear(); clearTrips(); sb.invoke.mockReset(); });
afterEach(() => { cleanup(); });

describe('pergunta ao agente — ligação', () => {
  it('cada mensagem enviada vira um evento, em ordem, sem viagem aberta', async () => {
    sb.invoke.mockResolvedValue({ data: { message: 'Certo.' }, error: null });
    const ref = mount();
    await act(async () => { await ref.current!.sendMessage('onde fica o melhor pastel de nata de Lisboa?'); });
    await act(async () => { await ref.current!.sendMessage('e precisa reservar?'); });
    expect(perguntas().map((e) => [e.props.n, e.props.has_trip])).toEqual([[1, false], [2, false]]);
  });

  it('o texto da pergunta não entra no registro', async () => {
    sb.invoke.mockResolvedValue({ data: { message: 'Certo.' }, error: null });
    const ref = mount();
    await act(async () => { await ref.current!.sendMessage('meu segredo é que vou pedir a Mariana em casamento'); });
    const anel = JSON.stringify(readEvents());
    expect(perguntas()).toHaveLength(1);
    expect(anel).not.toContain('segredo');
    expect(anel).not.toContain('Mariana');
  });

  it('a pergunta é contada mesmo quando o agente falha', async () => {
    sb.invoke.mockResolvedValue({ data: null, error: { message: 'fora do ar' } });
    const ref = mount();
    await act(async () => { await ref.current!.sendMessage('oi'); });
    expect(perguntas()).toHaveLength(1);
  });
});
