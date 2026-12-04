// M36a — registro de visões do assistente: cada visão lê a viagem (funções que já existem) e devolve dados + texto.
// Sem modelo, sem conta nova: números e nomes vêm de hoje.ts, flightRanking.ts e cockpitLines.ts.
import { createElement, type ReactElement } from 'react';
import { diaDeHoje, linhaHoje } from '@/lib/hoje';
import { flightChoiceLine, pendingFlightLine, pendingFlightQuote, pickBest, explainPick } from '@/lib/flightRanking';
import { analysisSummary } from '@/lib/cockpitLines';
import { airfarePaxOf } from '@/lib/pax';
import { PainelHoje, PainelVoo } from '@/components/ai/PainelVisao';

export type VisaoId = 'hoje' | 'voo';
export interface PainelRef { visao: VisaoId; params?: { tripId?: string } }

export interface Visao<D> {
  id: VisaoId;
  titulo: string;
  ler: (trip: any, params: Record<string, unknown>, agora: Date) => D | null; // eslint-disable-line @typescript-eslint/no-explicit-any
  texto: (dados: D | null) => string;
  Painel: (p: { tripId: string; agora?: Date }) => ReactElement;
}

export const TEXTO_HOJE_FORA = 'Hoje não cai dentro desta viagem.';
export const TEXTO_VOO_SEM = 'Sem voo encontrado ainda nesta viagem.';
export const TEXTO_SEM_VIAGEM = 'Abra uma viagem para eu mostrar.';

export const visaoHoje: Visao<{ linha: string }> = {
  id: 'hoje',
  titulo: 'hoje',
  ler: (trip, _p, agora) => { const linha = linhaHoje(trip, agora); return linha ? { linha } : null; },
  texto: (d) => d?.linha ?? TEXTO_HOJE_FORA,
  Painel: (p) => createElement(PainelHoje, p),
};

export interface DadosVoo { estado: 'pendente' | 'escolhido' | 'confirmado' | 'sem'; linhas: string[] }

export const visaoVoo: Visao<DadosVoo> = {
  id: 'voo',
  titulo: 'voo',
  ler: (trip) => {
    const out = trip?.outboundFlight;
    // (b) confirmado ou aplicado: mesma regra do chip de voo do cockpit (flightPillSubtitle).
    if (out?.source === 'confirmed' || out?.chosenBy === 'user' || (out?.chosenBy === 'kinu' && out.kinuPick)) {
      const linha = flightChoiceLine(out, {
        returnFlight: trip.returnFlight,
        total: Math.round(Number(trip.finances?.categories?.flights?.planned) || 0),
        payers: airfarePaxOf(trip).payers,
      });
      return { estado: out.source === 'confirmed' ? 'confirmado' : 'escolhido', linhas: [out.source === 'confirmed' ? `Voo confirmado · ${linha}` : linha] };
    }
    // (a) encontrado e ainda não aplicado.
    if (trip?.kinuFlightSearch?.pending) {
      const best = pickBest(trip.kinuFlightSearch.outbound ?? []);
      const q = pendingFlightQuote(trip);
      if (best) return { estado: 'pendente', linhas: [q ? pendingFlightLine(q) : explainPick(best), analysisSummary(trip)] };
    }
    return { estado: 'sem', linhas: [TEXTO_VOO_SEM] };
  },
  texto: (d) => (d ? d.linhas.join('\n') : TEXTO_VOO_SEM),
  Painel: (p) => createElement(PainelVoo, p),
};

export const VISOES = { hoje: visaoHoje, voo: visaoVoo } as const;

/** Guarda do chip "Meu dia de hoje": hoje cai dentro da viagem. */
export function hojeCaiNaViagem(trip: any, agora: Date): boolean { return diaDeHoje(trip, agora) !== null; } // eslint-disable-line @typescript-eslint/no-explicit-any
