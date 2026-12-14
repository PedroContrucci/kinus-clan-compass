// M40a — alternativa não é compromisso. Caminho real, sem rede:
// carga do agente → buildAgentImport → addTrip (localStorage) → listTrips → RoteiroDia.
// As cargas vêm da linha de base de 14/12/2026 (B4 Rio, B3 Gemini/Lisboa), reescritas no formato novo.
import { describe, it, expect, afterEach, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { render, cleanup } from '@testing-library/react';
import { RoteiroDia } from '@/components/cockpit/RoteiroDia';
import { buildAgentImport, importCardLines, normalizeImportDays, type ImportAgentParams } from '@/lib/importAgent';
import { addTrip, listTrips, normalizeTrip } from '@/lib/tripStore';
import { replanImportedTrip } from '@/lib/importItinerary';
import { alternativasOf, contarAlternativas, opcoesDoDia, textoAlternativa, textoOpcao } from '@/lib/importAlternativas';
import type { TripActivity } from '@/types/trip';

afterEach(cleanup);
const noRoute = async () => null;
type Item = { nome: string; tipo: string; hora?: string; periodo?: string; alternativas?: unknown };
const i = (nome: string, tipo: string, hora?: string, alternativas?: unknown): Item => ({ nome, tipo, ...(hora ? { hora } : {}), ...(alternativas !== undefined ? { alternativas } : {}) });

const RIO_BASE = { destino: 'Rio de Janeiro', data_ida: '2027-01-18', data_volta: '2027-01-21', viajantes: 4, adultos: 2, criancas_idades: [8, 12], origem: 'São Paulo', orcamento_total: 12000 };

/** B4 no formato NOVO: 13 compromissos, 6 alternativas presas ao item principal. */
const RIO_NOVO: ImportAgentParams = {
  ...RIO_BASE,
  dias: [
    { dia: 1, itens: [i('Polis Sucos', 'refeicao', '13:10'), i('Praia de Copacabana', 'passeio', '15:20'), i('Pedra do Arpoador', 'passeio', '17:40'), i('Garota de Ipanema', 'refeicao', '20:10', ['Bar Lagoa'])] },
    { dia: 2, itens: [i('Cristo Redentor', 'passeio', '09:20'), i('Bibi Sucos', 'refeicao', '13:10'), i('Pão de Açúcar', 'passeio', '15:40', ['Parque Lage']), i('Aconchego Carioca', 'refeicao', '20:20', ['Bráz Pizzaria'])] },
    { dia: 3, itens: [i('Praia de Ipanema', 'passeio', '10:10', ['AquaRio']), i('Braseiro da Gávea', 'refeicao', '13:20'), i('Lagoa Rodrigo de Freitas', 'passeio', '15:50'), i('Ferro e Farinha', 'refeicao', '20:30', ['Capricciosa'])] },
    { dia: 4, itens: [i('Museu do Amanhã', 'passeio', '08:40', ['MAR — Museu de Arte do Rio'])] },
  ],
};
/** A mesma carga SEM o campo: o que o roteiro custa só com os compromissos. */
const RIO_SEM: ImportAgentParams = { ...RIO_BASE, dias: RIO_NOVO.dias!.map((d) => ({ dia: d.dia, itens: d.itens!.map(({ alternativas: _a, ...rest }) => rest) })) };
/** B4 como o agente enviou em 14/12 (antes): as 6 alternativas como itens comuns, sem hora. */
const RIO_ANTES: ImportAgentParams = {
  ...RIO_BASE,
  dias: RIO_NOVO.dias!.map((d) => ({
    dia: d.dia,
    itens: d.itens!.flatMap((it) => {
      const { alternativas, ...rest } = it as Item;
      return [rest, ...((alternativas as string[] | undefined) ?? []).map((nome) => ({ nome, tipo: rest.tipo, periodo: 'jantar' }))];
    }),
  })),
};
const ALT_NAMES = ['Bar Lagoa', 'Parque Lage', 'Bráz Pizzaria', 'AquaRio', 'Capricciosa', 'MAR — Museu de Arte do Rio'];

/** B3 (Gemini, Lisboa) no formato novo: as duas alternativas têm a metade principal SEM lugar → opcoes do dia. */
const LISBOA_NOVO: ImportAgentParams = {
  destino: 'Lisboa', data_ida: '2027-01-11', data_volta: '2027-01-15', viajantes: 4, adultos: 2, criancas_idades: [8, 12], origem: 'São Paulo', orcamento_total: 25000,
  dias: [
    { dia: 1, itens: [i('Honorato', 'refeicao', '12:30'), i('Baixa e Praça do Comércio', 'passeio', '14:30'), i('Time Out Market Lisboa', 'refeicao', '19:00')] },
    { dia: 2, itens: [i('Pavilhão do Conhecimento', 'passeio', '10:00'), i('Oceanário de Lisboa', 'passeio', '14:30')], opcoes: [{ nome: 'Ramiro', periodo: 'jantar' }] },
    { dia: 3, itens: [i('Mosteiro dos Jerónimos', 'passeio', '09:30'), i('Pastéis de Belém', 'refeicao', '12:15'), i('Torre de Belém', 'passeio', '14:00'), i('Solar dos Nunes', 'refeicao', '19:30')] },
    { dia: 4, itens: [i('Jardim Zoológico de Lisboa', 'passeio', '10:00'), i('Castelo de São Jorge', 'passeio', '15:00')], opcoes: [{ nome: 'Honorato', periodo: 'jantar' }] },
  ],
};

type Out = Extract<Awaited<ReturnType<typeof buildAgentImport>>, { ok: true }>;
const build = async (p: ImportAgentParams): Promise<Out> => {
  const out = await buildAgentImport(p, 'São Paulo', { routeLookup: noRoute });
  if (out.ok === false) throw new Error(out.message);
  return out;
};
type Act = TripActivity & Record<string, unknown>;
const acts = (t: { days: { activities: unknown[] }[] }) => t.days.flatMap((d) => d.activities as Act[]);
const isLog = (a: Act) => /-slot-/.test(a.id);
const planned = (t: unknown) => Number((t as { finances?: { planned?: number } }).finances?.planned) || 0;
const startsWithAny = (name: string) => ALT_NAMES.some((n) => name.startsWith(n));

let novo: Out, sem: Out, antes: Out, lis: Out;
beforeAll(async () => {
  localStorage.clear();
  [novo, sem, antes, lis] = [await build(RIO_NOVO), await build(RIO_SEM), await build(RIO_ANTES), await build(LISBOA_NOVO)];
});

describe('M40a — alternativa não é compromisso (biblioteca)', () => {
  it('1. Rio: 13 compromissos e 6 alternativas; nenhuma alternativa vira atividade', () => {
    expect(novo.resumo.itens).toBe(13);
    expect(novo.resumo.alternativas).toBe(6);
    const user = acts(novo.trip).filter((a) => !isLog(a));
    expect(user).toHaveLength(13);
    expect(user.filter((a) => startsWithAny(a.name))).toEqual([]);
  });

  it('2. cada alternativa fica presa ao seu item principal, com nome do catálogo e preço de referência', () => {
    const by = (prefix: string) => acts(novo.trip).find((a) => a.name.startsWith(prefix))!;
    expect(alternativasOf(by('Garota de Ipanema'))).toEqual([{ nome: 'Bar Lagoa', catalogId: 'rio-bar-lagoa', nomeCatalogo: 'Bar Lagoa', custoRef: 440 }]);
    expect(alternativasOf(by('Pão de Açúcar')).map((a) => a.nomeCatalogo)).toEqual(['Parque Lage']);
    expect(alternativasOf(by('Pão de Açúcar'))[0].custoRef).toBeUndefined(); // grátis: sem preço inventado
    expect(alternativasOf(by('Aconchego Carioca')).map((a) => a.nome)).toEqual(['Bráz Pizzaria']);
    expect(alternativasOf(by('Praia de Ipanema')).map((a) => a.nome)).toEqual(['AquaRio']);
    expect(alternativasOf(by('Ferro e Farinha')).map((a) => a.nome)).toEqual(['Capricciosa']);
    expect(alternativasOf(by('Museu do Amanhã')).map((a) => a.catalogId)).toEqual(['rio-museu-arte-rio']);
    expect(contarAlternativas(novo.trip)).toBe(6);
  });

  it('3. orçamento: alternativa soma R$ 0 — igual ao roteiro sem alternativas, e R$ 1.620 abaixo do "antes"', () => {
    expect(planned(novo.trip)).toBe(planned(sem.trip));
    expect(planned(antes.trip) - planned(novo.trip)).toBe(1620);
    expect(antes.resumo.itens).toBe(19); // o "antes" da linha de base: 13 + 6 firmadas
  });

  it('4. horários: os 13 compromissos ficam na hora do usuário; some o jantar das 22:40/22:50/23:00', () => {
    const esperado = RIO_NOVO.dias!.flatMap((d) => d.itens!.map((x) => x.hora));
    const horas = novo.trip.days.flatMap((d) => (d.activities as Act[]).filter((a) => !isLog(a)).map((a) => a.time));
    expect(horas.slice().sort()).toEqual(esperado.slice().sort());
    expect(acts(antes.trip).filter((a) => !isLog(a) && a.time >= '22:00').length).toBeGreaterThanOrEqual(3);
    expect(acts(novo.trip).filter((a) => !isLog(a) && a.time >= '22:00')).toEqual([]);
  });

  it('5. Lisboa (Gemini): alternativa sem item principal vira opção do dia, guardada na viagem por data', () => {
    expect(lis.resumo.itens).toBe(11);
    expect(lis.resumo.alternativas).toBe(2);
    expect(acts(lis.trip).some((a) => /Ramiro/.test(a.name))).toBe(false);
    expect(opcoesDoDia(lis.trip, '2027-01-12')).toEqual([{ nome: 'Ramiro', catalogId: 'lis-ramiro', nomeCatalogo: 'Cervejaria Ramiro', custoRef: 800, data: '2027-01-12', periodo: 'jantar' }]);
    expect(opcoesDoDia(lis.trip, '2027-01-14').map((o) => o.nome)).toEqual(['Honorato']);
    expect(opcoesDoDia(lis.trip, '2027-01-13')).toEqual([]);
    // o Honorato do almoço do dia 1 continua compromisso
    expect(acts(lis.trip).filter((a) => /^Honorato/.test(a.name))).toHaveLength(1);
  });

  it('6. carga antiga (sem o campo) segue igual: nada de alternativas, nada de opções', () => {
    expect(sem.resumo.alternativas).toBe(0);
    expect('opcoesImportadas' in (sem.trip as object)).toBe(false);
    expect(acts(sem.trip).some((a) => 'alternativas' in a)).toBe(false);
    expect(importCardLines(RIO_SEM).lines.some((l) => /alternativa/.test(l))).toBe(false);
  });

  it('7. entrada suja: teto de 3 por item, sem repetição, sem a própria âncora, sem lixo', () => {
    const { days } = normalizeImportDays([
      { dia: 1, itens: [{ nome: 'Garota de Ipanema', tipo: 'refeicao', alternativas: ['Bar Lagoa', ' bar lagoa ', 42, '', null, 'Capricciosa', 'Bráz Pizzaria', 'Sushi Leblon'] }], opcoes: [{ nome: 'Bar Urca', periodo: 'madrugada' }, { nome: '' }, 'x', { nome: 'Bar Urca' }] },
      { dia: 2, itens: [{ nome: 'Polis Sucos', tipo: 'refeicao', alternativas: 'Bibi Sucos' }] },
    ]);
    expect(days[0].itens[0].alternativas).toEqual(['Bar Lagoa', 'Capricciosa', 'Bráz Pizzaria']);
    expect(days[0].opcoes).toEqual([{ nome: 'Bar Urca' }]);
    expect(days[1].itens[0].alternativas).toBeUndefined();
  });

  it('8. a própria âncora como alternativa é descartada', async () => {
    const out = await build({ ...RIO_BASE, dias: [{ dia: 1, itens: [i('Garota de Ipanema', 'refeicao', '20:10', ['Garota de Ipanema', 'Bar Lagoa'])] }, { dia: 2, itens: [i('Cristo Redentor', 'passeio', '09:20')] }] });
    const g = acts(out.trip).find((a) => a.name.startsWith('Garota'))!;
    expect(alternativasOf(g).map((a) => a.nome)).toEqual(['Bar Lagoa']);
    expect(out.resumo.alternativas).toBe(1);
  });

  it('9. troca de voo (replanImportedTrip): as alternativas continuam no item', () => {
    const t = novo.trip as unknown as Record<string, unknown> & { outboundFlight: never; returnFlight: never };
    const r = replanImportedTrip(t as never, { outbound: t.outboundFlight, return: t.returnFlight });
    expect(contarAlternativas({ days: r.days })).toBe(6);
  });
});

describe('M40a — cartão, armazenamento e tela', () => {
  it('10. cartão: "13 itens" e "6 alternativas guardadas · fora do orçamento"; singular; conta igual à biblioteca', () => {
    const { lines } = importCardLines(RIO_NOVO);
    expect(lines[1]).toMatch(/^4 dias · 13 itens · 13 reconhecidos/);
    expect(lines).toContain('6 alternativas guardadas · fora do orçamento');
    expect(importCardLines(LISBOA_NOVO).lines).toContain('2 alternativas guardadas · fora do orçamento');
    const um = importCardLines({ ...RIO_BASE, dias: [{ dia: 1, itens: [i('Garota de Ipanema', 'refeicao', '20:10', ['Bar Lagoa'])] }] });
    expect(um.lines).toContain('1 alternativa guardada · fora do orçamento');
  });

  it('11. localStorage: alternativas do item e opções da viagem sobrevivem à gravação e à leitura', () => {
    addTrip(novo.trip);
    addTrip(lis.trip);
    const rio = listTrips().find((t) => t.id === novo.trip.id)!;
    const lisboa = listTrips().find((t) => t.id === lis.trip.id)!;
    expect(contarAlternativas(rio)).toBe(6);
    expect(contarAlternativas(lisboa)).toBe(2);
    expect(opcoesDoDia(lisboa, '2027-01-12')[0].nomeCatalogo).toBe('Cervejaria Ramiro');
  });

  it('12. leitura limpa lixo: alternativa sem nome, preço negativo e campo não-lista saem', () => {
    const t = normalizeTrip({ id: 'x', days: [{ day: 1, activities: [
      { id: 'a', name: 'A', alternativas: [{ nome: 'Bar Lagoa', custoRef: -5 }, { nome: '' }, null, 'solto', { nome: 'B', custoRef: 99.6 }] },
      { id: 'b', name: 'B', alternativas: 'Bar Lagoa' },
    ] }] });
    const [a, b] = t.days[0].activities as Act[];
    expect(a.alternativas).toEqual([{ nome: 'Bar Lagoa' }, { nome: 'B', custoRef: 100 }]);
    expect('alternativas' in b).toBe(false);
  });

  it('13. tela: o item mostra "ou: …" e o dia mostra a opção sem item principal', () => {
    const rio = listTrips().find((t) => t.id === novo.trip.id)!;
    const d = rio.days.find((x) => (x.activities as Act[]).some((a) => a.name.startsWith('Garota de Ipanema')))!;
    const view = render(
      <RoteiroDia dayNumber={d.day} date={new Date(d.date as string)} activities={d.activities as TripActivity[]} destination="Rio de Janeiro" liveLegs={null}
        expandedIds={new Set()} onToggleExpand={() => {}} onCollapseAll={() => {}}
        renderMap={() => null} routeOpen={false} onRouteToggle={() => {}} onSwap={() => {}}
        opcoes={opcoesDoDia(lis.trip, '2027-01-12')} />,
    );
    expect(view.getAllByTestId('roteiro-alternativa').map((e) => e.textContent)).toEqual(['ou: Bar Lagoa · ~R$ 440, não somado']);
    expect(view.getByTestId('roteiro-opcao').textContent).toBe('Opção para o jantar: Cervejaria Ramiro · ~R$ 800, não somado');
    // o cabeçalho do dia conta só compromissos
    expect(view.container.querySelector('[data-roteiro-line="header"]')!.textContent).not.toMatch(/Bar Lagoa/);
  });

  it('14. dia sem alternativa nem opção: nada novo na tela', () => {
    const d = sem.trip.days[1];
    const view = render(
      <RoteiroDia dayNumber={d.day} date={new Date(d.date as string)} activities={d.activities as TripActivity[]} destination="Rio de Janeiro" liveLegs={null}
        expandedIds={new Set()} onToggleExpand={() => {}} onCollapseAll={() => {}}
        renderMap={() => null} routeOpen={false} onRouteToggle={() => {}} onSwap={() => {}} />,
    );
    expect(view.queryByTestId('roteiro-alternativa')).toBeNull();
    expect(view.queryByTestId('roteiro-opcoes-do-dia')).toBeNull();
  });

  it('15. textos: sem preço quando não há referência; período desconhecido vira "Opção do dia"', () => {
    expect(textoAlternativa({ nome: 'Solar dos Nunes' })).toBe('ou: Solar dos Nunes');
    expect(textoOpcao({ nome: 'X', data: '2027-01-12', periodo: 'madrugada' })).toBe('Opção do dia: X');
    expect(textoOpcao({ nome: 'X', data: '2027-01-12', periodo: 'almoco', custoRef: 1234 })).toBe('Opção para o almoço: X · ~R$ 1.234, não somado');
  });
});

describe('M40a — ferramenta e regra do agente', () => {
  const src = readFileSync('supabase/functions/kinu-ai/index.ts', 'utf8');
  const tool = src.slice(src.indexOf('name: "importar_roteiro"'), src.indexOf('name: "verificar_ofertas"'));

  it('16. importar_roteiro tem alternativas no item (até 3) e opcoes no dia (até 4), ambos opcionais', () => {
    expect(tool).toMatch(/alternativas: \{\s*type: "array", maxItems: 3, items: \{ type: "string", maxLength: 80 \}/);
    expect(tool).toMatch(/opcoes: \{\s*type: "array", maxItems: 4/);
    expect(tool).toContain('required: ["nome", "tipo"]');
    expect(tool).toContain('required: ["dia", "itens"]');
  });

  it('17. regra 10b(l): alternativa nunca vai em itens; as seis formas estão nomeadas; "X e Y" são dois itens', () => {
    const regra = src.slice(src.indexOf('(l) ALTERNATIVA NÃO É COMPROMISSO'), src.indexOf('(l) ALTERNATIVA NÃO É COMPROMISSO') + 700);
    expect(regra).toContain('NUNCA em itens');
    for (const forma of ['"X ou Y"', 'se preferir', 'alternativa: Y', 'outra opção: Y', 'caso chova', 'plano B']) expect(regra, forma).toContain(forma);
    expect(regra).toContain('opcoes do dia');
    expect(regra).toContain('"X e Y" não é alternativa');
  });
});
