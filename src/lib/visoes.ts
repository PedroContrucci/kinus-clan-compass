// M36a — registro de visões do assistente: cada visão lê a viagem (funções que já existem) e devolve dados + texto.
// Sem modelo, sem conta nova: números e nomes vêm de hoje.ts, flightRanking.ts e cockpitLines.ts.
import { createElement, type ReactElement } from 'react';
import { diaDeHoje, linhaHoje } from '@/lib/hoje';
import { flightChoiceLine, pendingFlightLine, pendingFlightQuote, pickBest, explainPick } from '@/lib/flightRanking';
import { analysisSummary } from '@/lib/cockpitLines';
import { airfarePaxOf } from '@/lib/pax';
import { kinuDidLines } from '@/lib/onboardingFlow';
import { ACTIVE } from '@/lib/inicioTrips';
import { PainelHoje, PainelVoo } from '@/components/ai/PainelVisao';

export type VisaoId = 'hoje' | 'voo';
export interface PainelRef { visao: VisaoId; params?: { tripId?: string } }

export interface Visao<D> {
  id: VisaoId;
  titulo: string;
  ler: (trip: any, params: Record<string, unknown>, agora: Date) => D | null; // eslint-disable-line @typescript-eslint/no-explicit-any
  texto: (dados: D | null) => string;
  Painel: (p: { tripId: string; agora?: Date }) => ReactElement;
  /** false = só há uma frase a dizer: a mensagem mostra o texto sem a caixa do painel. */
  temCaixa: (dados: D | null) => boolean;
}

export const TEXTO_HOJE_FORA = 'Hoje não cai dentro desta viagem.';
export const TEXTO_VOO_SEM = 'Esta viagem ainda não tem voo.';
export const TEXTO_SEM_VIAGEM = 'Abra uma viagem para eu mostrar.';

export const visaoHoje: Visao<{ linha: string }> = {
  id: 'hoje',
  titulo: 'hoje',
  ler: (trip, _p, agora) => { const linha = linhaHoje(trip, agora); return linha ? { linha } : null; },
  texto: (d) => d?.linha ?? TEXTO_HOJE_FORA,
  Painel: (p) => createElement(PainelHoje, p),
  temCaixa: (d) => d !== null,
};

export interface DadosVoo { estado: 'pendente' | 'escolhido' | 'confirmado' | 'estimado' | 'sem'; linhas: string[] }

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
    // (c) estimado, sem cotação: a MESMA linha que o card "KINU fez" da viagem mostra (kinuDidLines).
    if (out) return { estado: 'estimado', linhas: [kinuDidLines(trip).flight] };
    // (d) nenhum voo.
    return { estado: 'sem', linhas: [TEXTO_VOO_SEM] };
  },
  texto: (d) => (d ? d.linhas.join('\n') : TEXTO_VOO_SEM),
  Painel: (p) => createElement(PainelVoo, p),
  temCaixa: (d) => !!d && d.estado !== 'sem' && d.estado !== 'estimado',
};

export const VISOES = { hoje: visaoHoje, voo: visaoVoo } as const;

/** Guarda do chip "Meu dia de hoje": hoje cai dentro da viagem. */
export function hojeCaiNaViagem(trip: any, agora: Date): boolean { return diaDeHoje(trip, agora) !== null; } // eslint-disable-line @typescript-eslint/no-explicit-any

/** Saudação do modo assistente com exatamente uma viagem em curso hoje (dados da máquina); senão null. */
export function saudacaoEmViagem(trips: any[], agora: Date): string | null { // eslint-disable-line @typescript-eslint/no-explicit-any
  const t = viagemDosAtalhos({}, trips, agora);
  const h = t ? diaDeHoje(t, agora) : null;
  if (!t || !h) return null;
  return `Você está em viagem: ${String(t.destination ?? '')}, dia ${h.n} de ${h.m}. Toque num atalho ou pergunte.`;
}

/**
 * Viagem sobre a qual os atalhos agem: a aberta na tela, senão a escolhida na conversa; sem nenhuma das duas
 * (aba Início), a ÚNICA viagem em curso hoje — mesma regra de "ativa" que a linha "Hoje" do Início usa.
 * Duas ou mais em curso, ou nenhuma: null (sem atalho, sem tela de escolha).
 */
export function viagemDosAtalhos(
  ids: { aberta?: string | null; escolhida?: string | null } /* escolhida pode ser 'none' (pergunta geral) */, trips: any[], agora: Date, // eslint-disable-line @typescript-eslint/no-explicit-any
): any | null { // eslint-disable-line @typescript-eslint/no-explicit-any
  const id = ids.aberta ?? ids.escolhida ?? null;
  if (id) return trips.find((t) => t?.id === id) ?? null;
  const em = trips.filter((t) => ACTIVE.has(String(t?.status)) && hojeCaiNaViagem(t, agora));
  return em.length === 1 ? em[0] : null;
}
