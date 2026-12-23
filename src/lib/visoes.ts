// M36a — registro de visões do assistente: cada visão lê a viagem (funções que já existem) e devolve dados + texto.
// Sem modelo, sem conta nova: números e nomes vêm de hoje.ts, flightRanking.ts e cockpitLines.ts.
import { createElement, type ReactElement } from 'react';
import { format } from 'date-fns';
import { diaDeHoje, diaDoRoteiro, duracaoLegivel, linhaHoje } from '@/lib/hoje';
import { linhaFinanceiro, razaoBreakdown, razaoLines, razaoTotals } from '@/lib/razaoLines';
import { destinationRules, formatTileBRL, scopeChecklist, type DestinationRules } from '@/lib/tripScope';
import { prontidao } from '@/lib/roteiroBlocks';
import type { ChecklistItem } from '@/types/trip';
import { flightChoiceLine, pendingFlightLine, pendingFlightQuote, pickBest, explainPick } from '@/lib/flightRanking';
import { analysisSummary } from '@/lib/cockpitLines';
import { airfarePaxOf } from '@/lib/pax';
import { kinuDidLines } from '@/lib/onboardingFlow';
import { ACTIVE } from '@/lib/inicioTrips';
import { PainelBlocos } from '@/components/ai/PainelVisao';
import { getTrip } from '@/lib/tripStore';
import { composicaoDeAbertura, tituloDeAbertura } from '@/lib/blocos';

export type VisaoId = 'hoje' | 'voo' | 'orcamento' | 'dia' | 'preparacao';
/** Abas da viagem que um painel pode pedir para abrir. */
export type AbaDaViagem = 'painel' | 'roteiro' | 'financeiro' | 'preparacao';
/** 'abertura' (M43c) não é uma visão do registro: é a composição que a máquina monta ao entrar no modo assistente. */
export interface PainelRef { visao: VisaoId | 'abertura'; params?: { tripId?: string; dia?: number } }

export interface Visao<D> {
  id: VisaoId;
  titulo: string;
  /** Texto legível da linha "consultei:" (o id não muda). */
  rotulo: string;
  ler: (trip: any, params: Record<string, unknown>, agora: Date) => D | null; // eslint-disable-line @typescript-eslint/no-explicit-any
  texto: (dados: D | null) => string;
  Painel: (p: { tripId: string; agora?: Date; dia?: number; onAbrirAba?: (aba: AbaDaViagem) => void }) => ReactElement;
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
  Painel: (p) => createElement(PainelBlocos, { ...p, visao: 'hoje' }),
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
  Painel: (p) => createElement(PainelBlocos, { ...p, visao: 'voo' }),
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
  Painel: (p) => createElement(PainelBlocos, { ...p, visao: 'orcamento' }),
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
  Painel: (p) => createElement(PainelBlocos, { ...p, visao: 'dia' }),
  temCaixa: (d) => !!d && d.ok && d.itens.length > 0,
};

export interface DadosPreparacao { pct: number; done: number; total: number; prontos: number; itens: number; linha: string }

export const TEXTO_PREP_SEM_CHECKLIST = 'Esta viagem ainda não tem checklist';

/**
 * Checklist à vista: o gravado, recortado pelas regras do destino. É a MESMA conta da aba Preparação
 * (Viagens.tsx): item escondido pelas regras não aparece nem entra no contador.
 */
export function checklistVisivel(trip: any): { rules: DestinationRules; itens: ChecklistItem[] } { // eslint-disable-line @typescript-eslint/no-explicit-any
  const rules = destinationRules(trip);
  const scoped = scopeChecklist(Array.isArray(trip?.checklist) ? trip.checklist : [], rules);
  const hidden = new Set(scoped.hiddenIds);
  return { rules, itens: scoped.items.filter((i) => !hidden.has(i.id)) };
}

/** M42a — "se preparar" na conversa. Mesmas fontes da aba: prontidao (reservas) e o checklist recortado. */
export const visaoPreparacao: Visao<DadosPreparacao> = {
  id: 'preparacao',
  titulo: 'preparacao',
  rotulo: 'preparação',
  ler: (trip) => {
    const r = prontidao(trip);
    const { itens } = checklistVisivel(trip);
    const prontos = itens.filter((i) => i.checked).length;
    const reservas = `${r.done} de ${r.total} ${r.total === 1 ? 'reserva confirmada' : 'reservas confirmadas'}`;
    const check = itens.length > 0 ? `Checklist: ${prontos} de ${itens.length} prontos` : TEXTO_PREP_SEM_CHECKLIST;
    return { pct: r.pct, done: r.done, total: r.total, prontos, itens: itens.length, linha: `Prontidão ${r.pct}% · ${reservas} · ${check}.` };
  },
  texto: (d) => d?.linha ?? TEXTO_SEM_VIAGEM,
  Painel: (p) => createElement(PainelBlocos, { ...p, visao: 'preparacao' }),
  temCaixa: (d) => d !== null,
};

export const VISOES = { hoje: visaoHoje, voo: visaoVoo, orcamento: visaoOrcamento, dia: visaoDia, preparacao: visaoPreparacao } as const;

/**
 * M43a — texto vivo. O texto e a caixa de uma mensagem de painel, recalculados AGORA da viagem gravada.
 * É o que impede o texto de dizer "0 de 10" em cima de um painel que já diz "2 de 10".
 * `null` = a viagem não existe mais (quem chama fica com o que estava gravado na mensagem).
 */
export function painelVivo(ref: PainelRef | undefined, agora: Date = new Date()): { texto: string; temCaixa: boolean } | null {
  const tripId = ref?.params?.tripId;
  if (!ref || !tripId) return null;
  const trip = getTrip(tripId);
  if (!trip) return null;
  if (ref.visao === 'abertura') return { texto: tituloDeAbertura(trip, agora), temCaixa: composicaoDeAbertura(trip, agora).length > 0 };
  const v = VISOES[ref.visao];
  const dados = v.ler(trip, { dia: ref.params?.dia }, agora);
  return { texto: v.texto(dados as never), temCaixa: v.temCaixa(dados as never) };
}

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
  if (em.length === 1) return em[0];
  return em.length === 0 ? viagemUnica(trips, agora) : null;
}

/**
 * M43c — a única viagem de que se pode estar falando: rascunho ou ativa, ainda não encerrada, e só ela.
 * Com duas ou mais o KINU não assume (decisão de 20/10): devolve null e a tela oferece a escolha.
 */
export function viagemUnica(trips: any[], agora: Date): any | null { // eslint-disable-line @typescript-eslint/no-explicit-any
  const hoje = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}-${String(agora.getDate()).padStart(2, '0')}`;
  const vivas = trips.filter((t) => t?.destination && ['draft', 'active', 'ongoing'].includes(String(t?.status))
    && !(typeof t?.endDate === 'string' && t.endDate.length >= 10 && t.endDate.slice(0, 10) < hoje));
  return vivas.length === 1 ? vivas[0] : null;
}
