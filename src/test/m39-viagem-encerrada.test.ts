// M39 — viagem cuja data de fim já passou não é "viagem ativa" para o agente.
// Caso real (09/12): conta com uma viagem (Rio, 04–07/dez) e o agente abria toda
// resposta com "Sobre sua viagem ao Rio de Janeiro, 04–07/dez…", até para perguntas de Lisboa.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { accountGate, sanitizeAccount, ACCOUNT_RULES } from '../../supabase/functions/kinu-ai/account';

const trip = (id: string, destination: string, start: string, end: string, status = 'active') =>
  ({ id, destination, dates: { start, end }, status, travelers: 4, budget: 12000, summary: '' });
const conta = (trips: unknown[], activeTripId = '') =>
  sanitizeAccount({ profile: { name: 'Pedro', origin: '' }, trips, activeTripId });
const rio = trip('t-rio', 'Rio de Janeiro', '2026-12-04', '2026-12-07');
const lisboa = trip('t-lis', 'Lisboa', '2027-01-10', '2027-01-15');
const salvador = trip('t-ssa', 'Salvador', '2027-02-10', '2027-02-14');
const opts = (today?: string) => ({ hasOpenTrip: false, isEmergency: false, today });

describe('M39 — viagem encerrada', () => {
  it('única viagem da conta já terminou: sai do foco e o agente não é mandado nomeá-la', () => {
    const g = accountGate(conta([rio]), opts('2026-12-09'));
    expect(g.reply).toBeUndefined();
    expect(g.block).toContain('Rio de Janeiro · 04–07/dez · encerrada');
    expect(g.block).toContain('EM FOCO: nenhuma — não há viagem em aberto na conta');
    expect(g.block).not.toContain('Sobre sua viagem a Rio de Janeiro');
    expect(g.block).not.toContain('ativa');
  });

  it('no último dia a viagem ainda é ativa e segue em foco', () => {
    const g = accountGate(conta([rio]), opts('2026-12-07'));
    expect(g.block).toContain('Rio de Janeiro · 04–07/dez · ativa');
    expect(g.block).toContain('(a única da conta)');
    expect(g.block).toContain('Sobre sua viagem a Rio de Janeiro, 04–07/dez');
  });

  it('sem "today" (cliente ou chamada antiga) nada muda', () => {
    const g = accountGate(conta([rio]), { hasOpenTrip: false, isEmergency: false });
    expect(g.block).toContain('Rio de Janeiro · 04–07/dez · ativa');
    expect(g.block).toContain('(a única da conta)');
  });

  it('uma encerrada + uma em aberto: foco na que está em aberto, sem perguntar "qual viagem?"', () => {
    const g = accountGate(conta([rio, lisboa]), opts('2026-12-09'));
    expect(g.reply).toBeUndefined();
    expect(g.block).toContain('EM FOCO: Lisboa · 10–15/jan · ativa (a única em aberto)');
    expect(g.block).toContain('Rio de Janeiro · 04–07/dez · encerrada');
  });

  it('duas em aberto + uma encerrada: a pergunta lista só as duas em aberto', () => {
    const g = accountGate(conta([rio, lisboa, salvador]), opts('2026-12-09'));
    expect(g.reply).toContain('Você tem 2 viagens na conta');
    expect(g.reply).toContain('Lisboa');
    expect(g.reply).toContain('Salvador');
    expect(g.reply).not.toContain('Rio de Janeiro');
  });

  it('todas encerradas: não pergunta "qual viagem?" (antes perguntava com 2+)', () => {
    const fortaleza = trip('t-for', 'Fortaleza', '2026-11-10', '2026-11-15');
    const g = accountGate(conta([rio, fortaleza]), opts('2026-12-09'));
    expect(g.reply).toBeUndefined();
    expect(g.block).toContain('EM FOCO: nenhuma — não há viagem em aberto na conta');
  });

  it('encerrada escolhida pelo usuário continua em foco, com aviso de que já terminou', () => {
    const g = accountGate(conta([rio, lisboa], 't-rio'), opts('2026-12-09'));
    expect(g.block).toContain('EM FOCO: Rio de Janeiro · 04–07/dez · encerrada (escolhida pelo usuário)');
    expect(g.block).toContain('JÁ TERMINOU');
  });

  it('rascunho com datas passadas segue "rascunho", mas não entra em foco sozinho', () => {
    const g = accountGate(conta([trip('t-old', 'Gramado', '2026-10-01', '2026-10-05', 'draft')]), opts('2026-12-09'));
    expect(g.block).toContain('Gramado · 01–05/out · rascunho');
    expect(g.block).toContain('EM FOCO: nenhuma — não há viagem em aberto na conta');
  });

  it('a regra do prompt explica "encerrada" e deixa de exigir citar a viagem em pergunta de outro assunto', () => {
    expect(ACCOUNT_RULES).toContain('viagem marcada "encerrada"');
    expect(ACCOUNT_RULES).toContain('pergunta claramente sobre outro destino ou geral → responda direto, sem citar a viagem');
  });

  it('o index.ts passa a data de hoje no fuso do Brasil para o gate', () => {
    const index = readFileSync('supabase/functions/kinu-ai/index.ts', 'utf8');
    expect(index).toContain('today: todayBR,');
    expect(index).toMatch(/const todayBR = new Intl\.DateTimeFormat\('en-CA', \{ timeZone: 'America\/Sao_Paulo'/);
  });
});
