// LGPD (15/12): o feedback do check-in vai para uma tabela sem vínculo com a conta,
// então não pode levar nome nem dados do aparelho.
import { describe, it, expect, beforeEach } from 'vitest';
import { buildCheckinFeedbackRow } from '@/lib/tripCheckin';

describe('feedback do check-in — sem nome e sem aparelho', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('não leva o nome guardado no navegador', () => {
    localStorage.setItem('kinu_tester_name', 'Fulana de Tal');
    const row = buildCheckinFeedbackRow(5, 'adoramos', 'Lisboa');
    expect(row.tester_name).toBe('anônimo');
    expect(JSON.stringify(row)).not.toContain('Fulana');
  });

  it('não leva dados do aparelho', () => {
    const row = buildCheckinFeedbackRow(4, '', 'Rio de Janeiro') as Record<string, unknown>;
    expect(row).not.toHaveProperty('user_agent');
    expect(row).not.toHaveProperty('screen_size');
    expect(JSON.stringify(row)).not.toContain(navigator.userAgent);
  });

  it('leva exatamente seis campos', () => {
    const row = buildCheckinFeedbackRow(3, 'ok', 'Paris');
    expect(Object.keys(row).sort()).toEqual(
      ['app_version', 'category', 'message', 'page', 'rating', 'tester_name'],
    );
    expect(row.category).toBe('checkin');
    expect(row.rating).toBe(3);
  });

  it('usa o comentário quando há, e um texto padrão quando não há', () => {
    expect(buildCheckinFeedbackRow(5, '  foi ótimo  ', 'Lisboa').message).toBe('foi ótimo');
    expect(buildCheckinFeedbackRow(5, '   ', 'Lisboa').message).toBe('Check-in de Lisboa — 5/5');
    expect(buildCheckinFeedbackRow(2, '', '').message).toBe('Check-in de viagem — 2/5');
  });
});
