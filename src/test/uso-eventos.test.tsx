// Os três fatos de uso da régua do beta (21/12): abriu a preparação, viu o dia de hoje,
// perguntou ao agente. O que se prova aqui: contam uma vez quando devem, contam de novo
// quando devem, e não levam conteúdo.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup, fireEvent, screen } from '@testing-library/react';

vi.mock('@/integrations/kinu-beta/client', () => ({
  kinuBeta: {
    from: () => ({ insert: async () => ({ data: null, error: null }) }),
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } }, error: null }) },
  },
}));

import { readEvents } from '@/lib/kinuEvents';
import {
  EVT_ASKED, EVT_PREP_OPENED, EVT_TODAY_OPENED, chaveUmaVezPorDia, trackPergunta, trackUmaVezPorDia,
} from '@/lib/usoEventos';
import { HojeCard } from '@/components/hoje/HojeCard';

const DIA = new Date(2026, 11, 21, 9);
const AMANHA = new Date(2026, 11, 22, 9);
const de = (name: string) => readEvents().filter((e) => e.name === name);

beforeEach(() => { localStorage.clear(); });
afterEach(() => { cleanup(); });

describe('uma vez por dia, por viagem, por fonte', () => {
  it('conta a primeira abertura e ignora as repetidas no mesmo dia', () => {
    expect(trackUmaVezPorDia(EVT_PREP_OPENED, 't1', 'aba', {}, DIA)).toBe(true);
    expect(trackUmaVezPorDia(EVT_PREP_OPENED, 't1', 'aba', {}, DIA)).toBe(false);
    expect(trackUmaVezPorDia(EVT_PREP_OPENED, 't1', 'aba', {}, new Date(2026, 11, 21, 23, 59))).toBe(false);
    expect(de(EVT_PREP_OPENED)).toHaveLength(1);
    expect(de(EVT_PREP_OPENED)[0].props).toEqual({ trip_id: 't1', source: 'aba', date: '2026-12-21' });
  });

  it('conta de novo no dia seguinte, em outra viagem e por outra fonte', () => {
    trackUmaVezPorDia(EVT_PREP_OPENED, 't1', 'aba', {}, DIA);
    expect(trackUmaVezPorDia(EVT_PREP_OPENED, 't1', 'aba', {}, AMANHA)).toBe(true);
    expect(trackUmaVezPorDia(EVT_PREP_OPENED, 't2', 'aba', {}, DIA)).toBe(true);
    expect(trackUmaVezPorDia(EVT_PREP_OPENED, 't1', 'conversa', {}, DIA)).toBe(true);
    expect(de(EVT_PREP_OPENED)).toHaveLength(4);
  });

  it('a abertura do dia seguinte não é engolida pelo dedupe do emissor, mesmo sem nada entre as duas', () => {
    trackUmaVezPorDia(EVT_PREP_OPENED, 't1', 'aba', {}, DIA);
    trackUmaVezPorDia(EVT_PREP_OPENED, 't1', 'aba', {}, AMANHA);
    expect(de(EVT_PREP_OPENED).map((e) => e.props.date)).toEqual(['2026-12-21', '2026-12-22']);
  });

  it('sem viagem não conta nada', () => {
    expect(trackUmaVezPorDia(EVT_PREP_OPENED, '', 'aba', {}, DIA)).toBe(false);
    expect(readEvents()).toHaveLength(0);
  });

  it('a chave da guarda leva nome, viagem, fonte e dia', () => {
    expect(chaveUmaVezPorDia(EVT_TODAY_OPENED, 't1', 'inicio', DIA)).toBe('kinu_evt:trip.today_opened:t1:inicio:2026-12-21');
  });
});

describe('pergunta ao agente', () => {
  it('duas perguntas seguidas são dois eventos', () => {
    trackPergunta(1, true, new Date(2026, 11, 21, 9, 0, 0));
    trackPergunta(2, true, new Date(2026, 11, 21, 9, 0, 5));
    expect(de(EVT_ASKED)).toHaveLength(2);
    expect(de(EVT_ASKED).map((e) => e.props.n)).toEqual([1, 2]);
  });

  it('a primeira pergunta de duas conversas diferentes também são dois eventos', () => {
    trackPergunta(1, false, new Date(2026, 11, 21, 9, 0, 0));
    trackPergunta(1, false, new Date(2026, 11, 21, 9, 3, 0));
    expect(de(EVT_ASKED)).toHaveLength(2);
  });

  it('leva só a ordem, se havia viagem e a hora; nunca o texto', () => {
    trackPergunta(3, false, DIA);
    const [e] = de(EVT_ASKED);
    expect(Object.keys(e.props).sort()).toEqual(['has_trip', 'n', 't']);
    expect(e.props.has_trip).toBe(false);
    expect(typeof e.props.t).toBe('number');
  });
});

describe('cartão de hoje', () => {
  const trip: any = { id: 'v1', destination: 'Lisboa', status: 'active', days: [ // eslint-disable-line @typescript-eslint/no-explicit-any
    { day: 1, date: '2026-12-21', activities: [{ id: 'a1', time: '10:00', name: 'Passeio', duration: '2h' }] },
  ] };

  it('na conversa, conta ao aparecer, com a fonte "conversa"', () => {
    render(<HojeCard trip={trip} agora={DIA} embutido onOpen={() => {}} />);
    expect(de(EVT_TODAY_OPENED).map((e) => e.props)).toEqual([{ trip_id: 'v1', source: 'conversa', date: '2026-12-21', day: 1 }]);
  });

  it('no Início, recolhido não conta; ao abrir, conta com a fonte "inicio"', () => {
    render(<HojeCard trip={trip} agora={DIA} onOpen={() => {}} />);
    expect(de(EVT_TODAY_OPENED)).toHaveLength(0);
    fireEvent.click(screen.getAllByRole('button')[0]);
    expect(de(EVT_TODAY_OPENED).map((e) => e.props)).toEqual([{ trip_id: 'v1', source: 'inicio', date: '2026-12-21', day: 1 }]);
  });

  it('abrir, fechar e abrir de novo no mesmo dia conta uma vez só', () => {
    render(<HojeCard trip={trip} agora={DIA} onOpen={() => {}} />);
    const linha = screen.getAllByRole('button')[0];
    fireEvent.click(linha); fireEvent.click(linha); fireEvent.click(linha);
    expect(de(EVT_TODAY_OPENED)).toHaveLength(1);
  });

  it('fora das datas da viagem não conta', () => {
    render(<HojeCard trip={trip} agora={new Date(2027, 0, 5, 9)} embutido onOpen={() => {}} />);
    expect(de(EVT_TODAY_OPENED)).toHaveLength(0);
  });

  it('o evento não leva nome de lugar', () => {
    render(<HojeCard trip={trip} agora={DIA} embutido onOpen={() => {}} />);
    expect(JSON.stringify(de(EVT_TODAY_OPENED))).not.toContain('Passeio');
    expect(JSON.stringify(de(EVT_TODAY_OPENED))).not.toContain('Lisboa');
  });
});
