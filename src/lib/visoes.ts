// M36a — registro de visões do assistente: cada visão lê a viagem (funções que já existem) e devolve dados + texto.
// Sem modelo, sem conta nova: números e nomes vêm de hoje.ts, flightRanking.ts e cockpitLines.ts.
import { createElement, type ReactElement } from 'react';
import { format } from 'date-fns';
import { diaDeHoje, diaDoRoteiro, duracaoLegivel, linhaHoje } from '@/lib/hoje';
import { linhaFinanceiro, razaoBreakdown, razaoLines, razaoTotals } from '@/lib/razaoLines';
import { formatTileBRL } from '@/lib/tripScope';
import { flightChoiceLine, pendingFlightLine, pendingFlightQuote, pickBest, explainPick } from '@/lib/flightRanking';
import { analysisSummary } from '@/lib/cockpitLines';
import { airfarePaxOf } from '@/lib/pax';
import { kinuDidLines } from '@/lib/onboardingFlow';
import { ACTIVE } from '@/lib/inicioTrips';
import { PainelHoje, PainelVoo, PainelOrcamento, PainelDia } from '@/components/ai/PainelVisao';

export type VisaoId = 'hoje' | 'voo' | 'orcamento' | 'dia';
export interface PainelRef { visao: VisaoId; params?: { tripId?: string; dia?: number } }

export interface Visao<D> {
  id: VisaoId;
  titulo: string;
  /** Texto legível da linha "consultei:" (o id não muda). */
  rotulo: string;
  ler: (trip: any, params: Record<string, unknown>, agora: Date) => D | null; // eslint-disable-line @typescript-eslint/no-explicit-any
  texto: (dados: D | null) => string;
  Painel: (p: { tripId: string; agora?: Date; dia?: number }) => ReactElement;
  /** false = só há uma frase a dizer: a mensagem mostra o texto sem a caixa do painel. */
  temCaixa: (dados: D | null) => boolean;
}

export const TEXTO_HOJE_FORA = 'Hoje não cai dentro desta viagem.';
export const TEXTO_VOO_SEM = 'Esta viagem ainda não tem voo.';
export const TEXTO_SEM_VIAGEM = 'Abra uma viagem para eu mostrar.';

export const visaoHoje: Visao<{ linha: string }> = {
  id: 'hoje',
  titulo: 'hoje',
  rotulo: 'hoje',
  ler: (trip, _p, agora) => { const linha = linhaHoje(trip, agora); return linha ? { linha } : null; },
  texto: (d) => d?.linha ?? TEXTO_HOJE_FORA,
  Painel: (p) => createElement(PainelHoje, p),
  temCaixa: (d) => d !== null,
};

export interface DadosVoo { estado: 'pendente' | 'escolhido' | 'confirmado' | 'estimado' | 'sem'; linhas: string[] }

export const visaoVoo: Visao<DadosVoo> = {
  id: 'voo',
  titulo: 'voo',
  rotulo: 'voo',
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

export interface DadosOrcamento {
  budget: number; planned: number; confirmed: number; disponivel: number;
  categorias: { label: string; value: number }[]; analise: string; linha: string;
}

/** Mesmos números das telas: razaoLines/razaoTotals (tiles do Financeiro), linhaFinanceiro (Painel), razaoBreakdown, analysisSummary. */
export const visaoOrcamento: Visao<DadosOrcamento> = {
  id: 'orcamento',
  titulo: 'orcamento',
  rotulo: 'orçamento',
  ler: (trip) => {
    const lines = razaoLines(trip);
    const { planned, confirmed } = razaoTotals(lines);
    const budget = Number(trip?.budget) || 0;
    return {
      budget, planned, confirmed, disponivel: budget - planned - confirmed,
      categorias: razaoBreakdown(lines, 'planned').map((b) => ({ label: b.label, value: b.value })),
      analise: analysisSummary(trip), linha: linhaFinanceiro(trip),
    };
  },
  // Disponível com o MESMO formato do tile (formatTileBRL: negativo vira "-R$ …").
  texto: (d) => (d ? `${d.linha} · Disponível ${formatTileBRL(d.disponivel)}` : TEXTO_SEM_VIAGEM),
  Painel: (p) => createElement(PainelOrcamento, p),
  temCaixa: (d) => d !== null,
};

export type DadosDia =
  | { ok: true; n: number; m: number; data: string; itens: { id: string; time: string; name: string; duracao: string }[] }
  | { ok: false; m: number };

export const fraseDiaFora = (m: number) => `Esta viagem vai do dia 1 ao dia ${m}. Me diga qual deles você quer ver.`;

export const visaoDia: Visao<DadosDia> = {
  id: 'dia',
  titulo: 'dia',
  rotulo: 'dia',
  ler: (trip, params) => {
    const m = Array.isArray(trip?.days) ? trip.days.length : 0;
    const n = Number(params?.dia);
    const d = Number.isInteger(n) && n >= 1 ? diaDoRoteiro(trip, n) : null;
    if (!d) return { ok: false, m };
    return { ok: true, n: d.n, m: d.m, data: d.data ? format(d.data, 'dd/MM') : '', itens: d.itens.map((i) => ({ id: i.id, time: i.time, name: i.name, duracao: i.duration ? duracaoLegivel(i.duration) : '' })) };
  },
  texto: (d) => {
    if (!d || !d.ok) return fraseDiaFora(d?.m ?? 0);
    const k = d.itens.length;
    return `Dia ${d.n} de ${d.m}${d.data ? ` · ${d.data}` : ''} · ${k === 0 ? 'sem itens' : k === 1 ? '1 item' : `${k} itens`}.`;
  },
  Painel: (p) => createElement(PainelDia, p),
  temCaixa: (d) => !!d && d.ok && d.itens.length > 0,
};

export const VISOES = { hoje: visaoHoje, voo: visaoVoo, orcamento: visaoOrcamento, dia: visaoDia } as const;

export type PedidoPainel = { dia?: number; quando?: string };

/**
 * Resolve o pedido do modelo em (visão, params). `quando` (amanha/ontem) é resolvido AQUI, nunca pelo modelo; `dia` vence.
 * O dia de hoje de uma viagem em curso vira a visão "hoje". Fora disso (quando sem viagem em curso, resultado fora da faixa)
 * a visão "dia" fica sem número e a própria visão responde com a frase única.
 */
export function resolverPedidoPainel(visao: VisaoId, pedido: PedidoPainel, trip: any, agora: Date): { visao: VisaoId; params: { dia?: number } } { // eslint-disable-line @typescript-eslint/no-explicit-any
  if (visao !== 'dia') return { visao, params: {} };
  let n: number | undefined = Number.isInteger(pedido.dia) && (pedido.dia as number) >= 1 ? (pedido.dia as number) : undefined;
  if (n === undefined && (pedido.quando === 'amanha' || pedido.quando === 'ontem')) {
    const h = diaDeHoje(trip, agora);
    if (h) n = h.n + (pedido.quando === 'amanha' ? 1 : -1);
  }
  const h = diaDeHoje(trip, agora);
  if (n !== undefined && h && h.n === n) return { visao: 'hoje', params: {} };
  return { visao: 'dia', params: n !== undefined ? { dia: n } : {} };
}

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
