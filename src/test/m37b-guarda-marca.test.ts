// M37b — correções a–e + MARCAR. REAL = corpus de produção (fixtures/m37b-corpus-real.ts). 4/4 e 13/13 são medidos no MESMO corpus da calibração.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { guardNames, guardLogLine, namesForOutput, refineCandidates } from '../../supabase/functions/_shared/nameGuard';
import { CATALOG } from '../../supabase/functions/kinu-ai/catalog';
import { TURNS } from './fixtures/m37b-corpus-real';

const rio = CATALOG['Rio de Janeiro'];
const catalogBlock = [
  ...rio.items.map((i) => `${i.name} · ${i.neighborhood} · ${i.tip}`),
  ...rio.hotels.map((h) => `${h.name} · ${h.zone} · ${h.tip}`),
].join('\n');
const cityLine = `DESTINOS DISPONÍVEIS NO KINU: ${Object.keys(CATALOG).join(', ')}.`;
const ctx = `<trip_context>\nDestino: Rio de Janeiro\nFASE DA VIAGEM: DURANTE — dia 4 de 4, agora 13:02.\nPLANO DE HOJE:\n- 08:00 · Empório Jardim\n- 10:45 · Check-out do hotel\n- 11:15 · Transfer para Aeroporto\n- 14:00 · Voo de Volta (estimado)\n</trip_context>`;
const conta = (origem: string) => `<account_context>\nOrigem padrão do perfil: ${origem}\nViagens (1): Rio de Janeiro\n</account_context>`;
const farmacias = 'Drogarias Max Copacabana ⭐ 4.9 (408) R. Tonelero, 326 Copacabana\nDrogaria Qualidade 4.3 R. Figueiredo de Magalhães, 615 Copacabana';
const run = (id: string, origem = 'São Paulo') => {
  const t = TURNS.find((x) => x.id === id)!;
  const src = [catalogBlock, cityLine, ctx, conta(origem), ...Object.keys(CATALOG), ...(id === 'P4' ? [farmacias] : [])];
  return guardNames(t.reply, src, [t.q]);
};

describe('M37b — corpus REAL (17 turnos + variante sem origem da P1 = 18, mesmo corpus da calibração)', () => {
  it('17 turnos: 4 a acusar e 13 limpos', () => {
    expect(TURNS.length).toBe(17);
    expect(TURNS.filter((t) => t.must === 'clean').length).toBe(13);
    expect(TURNS.filter((t) => t.must === 'flag').length).toBe(4);
  });
  it('as 4 que TÊM de ser acusadas saem marked', () => {
    for (const t of TURNS.filter((x) => x.must === 'flag')) expect(run(t.id).outcome, t.id).toBe('marked');
  });
  it('as limpas saem clean', () => {
    const erros = TURNS.filter((x) => x.must === 'clean').map((t) => ({ id: t.id, f: run(t.id).flagged })).filter((x) => x.f.length);
    expect(erros).toEqual([]);
  });
  it('P1 sem origem no perfil: "São Paulo" sai marcado; com origem, limpa (D1)', () => {
    expect(run('P1', 'São Paulo').flagged).toEqual([]);
    expect(run('P1', 'NÃO INFORMADA').flagged).toEqual(['São Paulo']);
  });
  it('P8: acusa LATAM e Gol; "Azul" escapa (limite conhecido, D3)', () => {
    const f = run('P8').flagged;
    expect(f).toEqual(['LATAM', 'Gol']);
  });
  it('P7 (hospital): marca nada — Google Maps, SAMU, Bombeiros, UPA são utilidades', () => {
    expect(run('P7').flagged).toEqual([]);
  });
});

describe('M37b — correções', () => {
  const g = (t: string) => guardNames(t, [catalogBlock, cityLine], []).flagged;
  it('(b) utilidade só passa se TODOS os tokens forem utilidade', () => {
    expect(g('Ligue para a **Polícia Civil** ou vá à **Delegacia**. Procure o **Consulado** ou a **Embaixada**, o **Pronto-Socorro**, o **CVV** e a **Polícia Federal**.')).toEqual([]);
    expect(g('Vá ao **Hospital Civil** agora.')).toEqual(['Hospital Civil']);
    expect(g('Chame um Uber ou pelo Waze e WhatsApp.')).toEqual([]);
  });
  it('(c) frase comum em negrito não é nome; nome com maiúscula depois da primeira é', () => {
    expect(refineCandidates(['Roupas leves', 'Trajes de banho', 'Capa de chuva leve', 'Dica de irmão mais velho'])).toEqual([]);
    expect(refineCandidates(['Praia Vermelha'])).toEqual(['Praia Vermelha']);
  });
  it('(d) 1 letra e siglas de ruído saem', () => {
    expect(refineCandidates(['C', 'R', 'FPS', 'UV'])).toEqual([]);
  });
  it('(e) candidatos colados são partidos', () => {
    expect(refineCandidates(['Rio → São Paulo', 'LATAM, Gol', 'Aeroporto do Galeão (GIG)'])).toEqual(['Rio', 'São Paulo', 'LATAM', 'Gol', 'Aeroporto do Galeão', 'GIG']);
  });
  it('lista fora de utilidades e sem fonte continua marcada', () => {
    expect(g('Tem o **Bar do Zé** e o **Hotel Fictício**.')).toEqual(['Bar do Zé', 'Hotel Fictício']);
  });
});

describe('M37b — veredito, log e JSON', () => {
  it('só clean e marked; log sem lista em clean; marked com n e ≤5×40', () => {
    expect(guardLogLine({ outcome: 'clean', flagged: [] })).toBe('[m37-guard] outcome=clean');
    expect(guardLogLine({ outcome: 'error' })).toBe('[m37-guard] outcome=error');
    const muitos = ['A'.repeat(50), 'B1', 'C1', 'D1', 'E1', 'F1', 'G1'];
    const l = guardLogLine({ outcome: 'marked', flagged: muitos });
    expect(l).toMatch(/^\[m37-guard\] outcome=marked n=7 cands=\[/);
    expect(JSON.parse(l.split('cands=')[1])).toEqual(['A'.repeat(40), 'B1', 'C1', 'D1', 'E1']);
    expect(namesForOutput(muitos).length).toBe(5);
  });
  it('1 candidato já marca (n ≥ 1)', () => {
    expect(guardNames('Vá ao **Bar do Zé**.', [catalogBlock], []).outcome).toBe('marked');
  });
  it('gancho em index.ts: depois de assistantMessage, antes do Response, fonte inclui gate.block, nunca troca a resposta, campo só em marked', () => {
    const src = readFileSync('supabase/functions/kinu-ai/index.ts', 'utf8');
    const iMsg = src.indexOf('const assistantMessage =');
    const iHook = src.indexOf('M37b — guarda de nomes: MARCA');
    const iResp = src.indexOf('JSON.stringify({ \n        message: assistantMessage');
    expect(iMsg).toBeGreaterThan(0);
    expect(iHook).toBeGreaterThan(iMsg);
    expect(iResp).toBeGreaterThan(iHook);
    const hook = src.slice(iHook, iResp);
    expect(hook).not.toContain('MODO SOMBRA');
    expect(hook).toMatch(/try \{[\s\S]*\} catch \(_guardErr\)/);
    expect(hook).not.toMatch(/assistantMessage\s*=[^=]/);
    expect(hook).toContain('gate.block');
    expect(hook).toContain('recordGuard("error")');
    expect(hook).toMatch(/naoVerificados = undefined/);
    expect(src).toContain('...(naoVerificados ? { naoVerificados');
    expect(src).not.toMatch(/flagged_multi|shadowLogLine/);
  });
});
