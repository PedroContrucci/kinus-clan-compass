// M29a — rotas domésticas de São Paulo na tabela FLIGHT_DURATION, pelo caminho de criar_viagem.
import { describe, expect, it } from 'vitest';
import { planFromAgent } from '@/lib/destinationPicker';
import { buildDraftTrip } from '@/lib/createTrip';

const noRoute = async () => null;
const trip = async (destino: string) => {
  const plan = planFromAgent({
    destino, data_ida: '2027-01-18', data_volta: '2027-01-22', viajantes: 4, adultos: 2,
    criancas_idades: [8, 12], origem: 'São Paulo', estilo: 'conforto',
  }, 'São Paulo');
  if (!plan) throw new Error('plano nulo');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (await buildDraftTrip(plan.input, { routeLookup: noRoute })) as any;
};

describe('M29a — duração de voo doméstico a partir de São Paulo', () => {
  const casos: [string, string, string][] = [
    ['Rio de Janeiro', '09:00', '1h'],
    ['Salvador', '10:24', '2.4h'],
    ['Gramado', '09:42', '1.7h'],
    ['Porto Seguro', '10:00', '2h'],
  ];
  for (const [cidade, chega, dur] of casos) {
    it(`${cidade}: ida 08:00, chega ${chega} no mesmo dia, duração conhecida`, async () => {
      const f = (await trip(cidade)).flights.outbound;
      expect(f.departureTime).toBe('08:00');
      expect(f.arrivalTime).toBe(chega);
      expect(String(f.arrivalDate).slice(0, 10)).toBe(String(f.departureDate).slice(0, 10));
      expect(f.durationKnown).toBe(true);
      expect(f.duration).toBe(dur);
      expect(f.duration).not.toBe('4h');
    });
  }
});
