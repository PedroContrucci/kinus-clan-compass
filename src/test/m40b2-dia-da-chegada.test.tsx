// M40b-2 — dia da chegada: só avisa o que realmente conflita (item antes de dar para chegar do aeroporto).
// Item antes do check-in NÃO é conflito: a linha do check-in ganha uma dica de como proceder.
// Decisão do Pedro (14/12/2026): "almoçar antes ou perto do check-in está ok".
import { describe, it, expect, afterEach, beforeAll, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { render, cleanup } from '@testing-library/react';
import { RoteiroDia } from '@/components/cockpit/RoteiroDia';
import { buildAgentImport, type ImportAgentParams } from '@/lib/importAgent';
import { chegadaMotivoOf, replanImportedTrip } from '@/lib/importItinerary';
import { DICA_CHECKIN, dicaCheckinDe, pedeDicaCheckin } from '@/lib/dicaCheckin';
import { AIRPORT_HOP_MIN } from '@/lib/itineraryEngine';
import { addTrip, listTrips } from '@/lib/tripStore';
import type { TripActivity } from '@/types/trip';

afterEach(cleanup);
const noRoute = async () => null;
const carga = (nome: string) => JSON.parse(readFileSync(`src/test/fixtures/m40b/${nome}.carga.json`, 'utf8')) as ImportAgentParams;
type Act = TripActivity & Record<string, unknown>;
type Out = Extract<Awaited<ReturnType<typeof buildAgentImport>>, { ok: true }>;
const build = async (p: ImportAgentParams): Promise<Out> => {
  const out = await buildAgentImport(p, 'São Paulo', { routeLookup: noRoute });
  if (out.ok === false) throw new Error(out.message);
  return out;
};
const acts = (t: { days: { activities: unknown[] }[] }) => t.days.flatMap((d) => d.activities as Act[]);
const chegadas = (t: { days: { activities: unknown[] }[] }) => acts(t).filter((a) => a.janelaMotivo === 'chegada');

/** Lisboa: o voo estimado pousa às 09:00 de 11/01; check-in às 15:00. */
const LISBOA: ImportAgentParams = {
  destino: 'Lisboa', data_ida: '2027-01-11', data_volta: '2027-01-14', viajantes: 4, adultos: 2, criancas_idades: [8, 12], origem: 'São Paulo',
  dias: [
    { dia: 1, itens: [
      { nome: 'Pastéis de Belém', tipo: 'refeicao', hora: '08:30' },   // antes do pouso
      { nome: 'Mosteiro dos Jerónimos', tipo: 'passeio', hora: '09:30' }, // 30 min depois do pouso: não dá para chegar
      { nome: 'Senhor Peixe', tipo: 'refeicao', hora: '12:40' },       // antes do check-in: ok
      { nome: 'Castelo de São Jorge', tipo: 'passeio', hora: '17:10' },
    ] },
    { dia: 2, itens: [{ nome: 'Oceanário de Lisboa', tipo: 'passeio', hora: '08:10' }] },
  ],
};

let lis: Out;
beforeAll(async () => { localStorage.clear(); lis = await build(LISBOA); });

describe('M40b-2 — o que é conflito no dia da chegada', () => {
  it('1. chegadaMotivoOf: conflito = antes do pouso + trecho aeroporto → cidade do motor', () => {
    const out = { arrivalTime: '09:00', tzKnown: true };
    expect(AIRPORT_HOP_MIN).toBe(45);
    expect(chegadaMotivoOf({ time: '08:30' }, out)).toEqual({ hora: '09:00' });
    expect(chegadaMotivoOf({ time: '09:44' }, out)).toEqual({ hora: '09:00' });
    expect(chegadaMotivoOf({ time: '09:45' }, out)).toBeNull();
    expect(chegadaMotivoOf({ time: '13:10' }, out)).toBeNull();
  });

  it('2. sem pouso confiável não há aviso: fuso desconhecido, hora inválida, voo ausente', () => {
    expect(chegadaMotivoOf({ time: '06:00' }, { arrivalTime: '09:00', tzKnown: false })).toBeNull();
    expect(chegadaMotivoOf({ time: '06:00' }, { arrivalTime: 'a confirmar' })).toBeNull();
    expect(chegadaMotivoOf({ time: '06:00' }, undefined)).toBeNull();
    expect(chegadaMotivoOf({ time: 'cedo' }, { arrivalTime: '09:00' })).toBeNull();
  });

  it('3. Lisboa: avisa os dois itens impossíveis, não mexe na hora deles e deixa o almoço antes do check-in em paz', () => {
    const marcados = chegadas(lis.trip);
    expect(marcados.map((a) => a.time)).toEqual(['08:30', '09:30']);
    for (const a of marcados) { expect(a.foraDaJanela).toBe(true); expect(a.janelaHora).toBe('09:00'); }
    const almoco = acts(lis.trip).find((a) => a.name.startsWith('Senhor Peixe'))!;
    expect(almoco.time).toBe('12:40');
    expect(almoco.foraDaJanela).toBeUndefined();
    expect(lis.resumo.foraDaJanela.filter((f) => f.motivo === 'começa antes da chegada do voo').map((f) => f.data)).toEqual(['2027-01-11', '2027-01-11']);
    // o dia seguinte não é dia de chegada: 08:10 não é avisado
    expect(acts(lis.trip).find((a) => a.name.startsWith('Oceanário'))!.janelaMotivo).toBeUndefined();
  });

  it.each(['b1-lisboa', 'b2-lisboa-formatos', 'b3-gemini-antes', 'b4-rio-antes', 'b4-rio-depois'])(
    '4. sem ruído nas cargas reais de 14/12: %s não ganha aviso de chegada', async (nome) => {
      const out = await build(carga(nome));
      expect(chegadas(out.trip)).toEqual([]);
      expect(out.resumo.foraDaJanela.some((f) => f.motivo === 'começa antes da chegada do voo')).toBe(false);
    });

  it('5. troca de voo: a marca segue o pouso ATUAL — aparece com voo que chega tarde e some com voo que chega cedo', async () => {
    const rio = await build(carga('b4-rio-depois')); // pouso estimado 09:00; almoço 13:10; praia 15:20
    const t = rio.trip as unknown as Record<string, unknown> & { outboundFlight: { option: Record<string, unknown> }; returnFlight: never };
    const tarde = { ...t.outboundFlight, option: { ...t.outboundFlight.option, departureTime: '13:00', arrivalTime: '14:00' } };
    const r1 = replanImportedTrip(t as never, { outbound: tarde as never, return: t.returnFlight });
    const m1 = chegadas({ days: r1.days });
    expect(m1.map((a) => a.name)).toEqual(['Polis Sucos']); // 13:10 < 14:00 + 45; a praia das 15:20 cabe
    expect(m1[0].time).toBe('13:10');
    expect(m1[0].janelaHora).toBe('14:00');
    const cedo = { ...t.outboundFlight, option: { ...t.outboundFlight.option, departureTime: '06:00', arrivalTime: '07:00' } };
    const r2 = replanImportedTrip({ ...t, days: r1.days } as never, { outbound: cedo as never, return: t.returnFlight });
    expect(chegadas({ days: r2.days })).toEqual([]);
    expect(acts({ days: r2.days }).find((a) => a.name === 'Polis Sucos')!.foraDaJanela).toBeUndefined();
  });
});

describe('M40b-2 — dica do check-in', () => {
  const dia = (itens: Array<[string, string]>) => itens.map(([id, time]) => ({ id, time }));

  it('6. cabe quando há passeio ou refeição antes do check-in; logística não conta', () => {
    expect(pedeDicaCheckin(dia([['day-0-rio-polis-sucos', '13:10'], ['day-0-slot-checkin', '14:00']]))).toBe(true);
    expect(pedeDicaCheckin(dia([['day-0-slot-flight-out', '08:00'], ['day-0-slot-checkin', '14:00'], ['day-0-rio-arpoador', '17:40']]))).toBe(false);
    expect(pedeDicaCheckin(dia([['day-0-rio-polis-sucos', '13:10']]))).toBe(false); // dia sem check-in
    expect(pedeDicaCheckin(dia([['day-0-rio-polis-sucos', '14:00'], ['day-0-slot-checkin', '14:00']]))).toBe(false);
    expect(pedeDicaCheckin(null)).toBe(false);
  });

  it('7. só a linha do check-in recebe a dica', () => {
    const d = dia([['day-0-rio-polis-sucos', '13:10'], ['day-0-slot-checkin', '14:00']]);
    expect(dicaCheckinDe('day-0-slot-checkin', d)).toBe(DICA_CHECKIN);
    expect(dicaCheckinDe('day-0-rio-polis-sucos', d)).toBeNull();
    expect(DICA_CHECKIN).toMatch(/guardar as malas/);
  });
});

describe('M40b-2 — tela (caminho real: importação → localStorage → RoteiroDia)', () => {
  const mount = (d: { day: number; date?: unknown; activities: unknown[] }, destination: string) => render(
    <RoteiroDia dayNumber={d.day} date={new Date(d.date as string)} activities={d.activities as TripActivity[]} destination={destination} liveLegs={null}
      expandedIds={new Set()} onToggleExpand={() => {}} onCollapseAll={() => {}}
      renderMap={() => null} routeOpen={false} onRouteToggle={() => {}} onSwap={() => {}} />,
  );

  it('8. o aviso diz a hora do pouso, e a marca sobrevive à gravação', () => {
    addTrip(lis.trip);
    const t = listTrips().find((x) => x.id === lis.trip.id)!;
    const d = t.days.find((x) => (x.activities as Act[]).some((a) => /-slot-checkin$/.test(a.id)))!;
    expect((d.activities as Act[]).filter((a) => a.janelaMotivo === 'chegada').map((a) => a.janelaHora)).toEqual(['09:00', '09:00']);
    const view = mount(d, 'Lisboa');
    expect(view.getAllByTestId('roteiro-aviso-janela').map((e) => e.textContent)).toEqual([
      '⚠️ Antes da chegada: o voo pousa às 09:00',
      '⚠️ Antes da chegada: o voo pousa às 09:00',
    ]);
    // o almoço das 12:40 fica antes do check-in das 15:00 → dica na linha do check-in, sem alerta no almoço
    expect(view.getAllByTestId('roteiro-dica-checkin').map((e) => e.textContent)).toEqual([`💡 ${DICA_CHECKIN}`]);
  });

  it('9. dia sem item antes do check-in: sem dica; dia da volta continua com o aviso de sempre', async () => {
    const out = await build({ ...LISBOA, dias: [{ dia: 1, itens: [{ nome: 'Castelo de São Jorge', tipo: 'passeio', hora: '17:10' }] }, { dia: 4, itens: [{ nome: 'Museu Calouste Gulbenkian', tipo: 'passeio', hora: '08:50' }] }] });
    const chegada = out.trip.days.find((x) => (x.activities as Act[]).some((a) => /-slot-checkin$/.test(a.id)))!;
    expect(mount(chegada, 'Lisboa').queryByTestId('roteiro-dica-checkin')).toBeNull();
    cleanup();
    const volta = out.trip.days.find((x) => (x.activities as Act[]).some((a) => /-slot-flight-back$/.test(a.id)))!;
    const avisos = mount(volta, 'Lisboa').getAllByTestId('roteiro-aviso-janela').map((e) => e.textContent);
    expect(avisos.every((t) => /check-out|voo de volta/.test(String(t)))).toBe(true);
  });
});

describe('M40b-2 — PDF', () => {
  it('10. a dica sai sob o check-in', async () => {
    const pdfTexts: string[] = [];
    vi.resetModules();
    vi.doMock('jspdf', () => {
      class FakePdf {
        constructor() {
          const proxy: unknown = new Proxy(this, {
            get(_t, p) {
              if (p === 'then') return undefined;
              if (p === 'internal') return { pageSize: { getWidth: () => 210, getHeight: () => 297, width: 210, height: 297 }, getNumberOfPages: () => 1 };
              if (p === 'text') return (t: unknown) => { pdfTexts.push(Array.isArray(t) ? t.join(' ') : String(t)); return proxy; };
              if (p === 'getTextWidth') return (t: unknown) => String(t).length * 2;
              if (p === 'splitTextToSize') return (t: unknown) => [String(t)];
              if (p === 'getNumberOfPages' || p === 'getFontSize') return () => 1;
              return () => proxy;
            },
          });
          return proxy as FakePdf;
        }
      }
      return { default: FakePdf, jsPDF: FakePdf };
    });
    vi.doMock('qrcode', () => ({ default: { toDataURL: async () => '' } }));
    const { exportTripPDF } = await import('@/lib/tripPdfExport');
    vi.stubGlobal('fetch', async () => { throw new Error('offline'); });
    vi.stubGlobal('Image', class { onerror?: () => void; onload?: () => void; set src(_u: string) { setTimeout(() => this.onerror?.(), 0); } });
    const a = (id: string, name: string, category: string, time: string) => ({ id: `day-0-${id}`, name, category, type: category, time, status: 'planned', description: '', cost: 0, location: '' });
    await exportTripPDF({
      id: 'm40b2', destination: 'Rio de Janeiro', origin: 'São Paulo', startDate: '2027-01-18', endDate: '2027-01-21', travelers: { adults: 2, children: 0 }, status: 'draft',
      days: [{ day: 1, date: '2027-01-18', title: 'Chegada', activities: [a('rio-polis-sucos', 'Polis Sucos', 'restaurante', '13:10'), a('slot-checkin', 'Check-in no hotel', 'hotel', '14:00'), a('rio-arpoador', 'Pedra do Arpoador', 'passeio', '17:40')] }],
    } as never);
    vi.unstubAllGlobals();
    vi.doUnmock('jspdf'); vi.doUnmock('qrcode');
    const i = pdfTexts.findIndex((t) => /Check-in no hotel/.test(t));
    expect(i).toBeGreaterThanOrEqual(0);
    expect(pdfTexts.slice(i + 1, i + 4)).toContain(`Dica: ${DICA_CHECKIN}`);
    expect(pdfTexts.filter((t) => t.startsWith('Dica: Chegou antes'))).toHaveLength(1);
  });
});
