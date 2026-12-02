import { describe, it, expect } from 'vitest';
import { planFromAgent } from '@/lib/destinationPicker';
import { buildDraftTrip } from '@/lib/createTrip';
import { tripFacts, tripFactsText } from '@/lib/tripFacts';

async function cena(destino: string, ida: string, volta: string, teto: number) {
  const plan = planFromAgent({ destino, data_ida: ida, data_volta: volta, viajantes: 4, adultos: 2, criancas_idades: [8, 12], origem: 'São Paulo', estilo: 'conforto', orcamento_total: teto }, undefined)!;
  const trip = await buildDraftTrip({ ...plan.input, budgetAmount: plan.cap }, { routeLookup: async () => null });
  return tripFacts(trip);
}

describe('tripFacts — Cena A: Rio, 18 a 22/01/2027', () => {
  it('fatos medidos', async () => {
    const f = await cena('Rio de Janeiro', '2027-01-18', '2027-01-22', 12000);
    expect(f.viajantes).toEqual({ adultos: 2, criancas: 2 });
    expect(f.origem).toBe('São Paulo');
    expect(f.perfil).toBe('Conforto');
    expect(f.dias.map((d) => [d.data, d.diaSemana, d.tipo])).toEqual([
      ['2027-01-18', 'segunda', 'chegada'], ['2027-01-19', 'terça', 'cheio'], ['2027-01-20', 'quarta', 'cheio'],
      ['2027-01-21', 'quinta', 'cheio'], ['2027-01-22', 'sexta', 'volta'],
    ]);
    expect(f.dias[2].aviso).toMatch(/^20\/01/);
    expect(f.dias[1].fechados).toContain('Bar do David');
    expect(f.voo.ida).toEqual({ data: '2027-01-18', saida: '08:00', chegada: '09:00', dataChegada: '2027-01-18', estimado: true });
    expect(f.voo.volta?.saida).toBe('14:00');
    expect(f.hotel).toMatchObject({ nome: 'Arena Copacabana Hotel', checkinHora: '14:00', checkoutData: '2027-01-22', checkoutHora: '10:45', noites: 4 });
    expect(f.transferVolta).toEqual({ hora: '11:15', valor: 154 });
    expect(f.janelas).toEqual({ chegadaPrimeiroItemAPartirDe: '11:00', voltaUltimoItemAte: '10:45' });
    expect(f.saldo).toEqual({ teto: 12000, voo: 3200, hotel: 3100, transfer: 154, disponivel: 5546 });
    expect(f.multiplicadores).toEqual({ refeicao: 4, ingresso: 2 });
  });
  it('texto estável', async () => {
    const t = tripFactsText(await cena('Rio de Janeiro', '2027-01-18', '2027-01-22', 12000));
    expect(t).toBe(tripFactsText(await cena('Rio de Janeiro', '2027-01-18', '2027-01-22', 12000)));
    expect(t).toMatchSnapshot();
  });
});

describe('tripFacts — Cena B: Lisboa, 10 a 15/01/2027', () => {
  it('fatos medidos', async () => {
    const f = await cena('Lisboa', '2027-01-10', '2027-01-15', 25000);
    expect(f.voo.ida).toMatchObject({ data: '2027-01-10', saida: '21:00', chegada: '09:00', dataChegada: '2027-01-11', estimado: true });
    expect(f.dias.map((d) => [d.data, d.diaSemana])).toEqual([
      ['2027-01-11', 'segunda'], ['2027-01-12', 'terça'], ['2027-01-13', 'quarta'], ['2027-01-14', 'quinta'], ['2027-01-15', 'sexta'],
    ]);
    expect(f.hotel).toMatchObject({ nome: 'My Story Hotel Rossio', noites: 4, checkinHora: '15:00', checkoutData: '2027-01-15', checkoutHora: '09:45' });
    expect(f.transferVolta).toEqual({ hora: '10:15', valor: 198 });
    expect(f.janelas.voltaUltimoItemAte).toBe('09:45');
    expect(f.saldo?.disponivel).toBe(25000 - 16800 - 3100 - 198);
  });
  it('texto estável', async () => {
    expect(tripFactsText(await cena('Lisboa', '2027-01-10', '2027-01-15', 25000))).toMatchSnapshot();
  });
});
