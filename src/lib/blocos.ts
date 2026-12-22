// blocos — M43a. O vocabulário de blocos com que a conversa monta um painel.
//
// Um bloco = uma leitura da viagem que vira UMA LINHA de texto (aqui) + um corpo desenhado
// (em PainelVisao.tsx). Nenhum número nasce aqui: cada linha sai das mesmas funções que as
// telas já usam. As cinco visões prontas passam a ser listas de blocos (COMPOSICOES_PRONTAS).
//
// Regra do desenho: bloco sem dado nesta viagem devolve `null` na linha e cai fora da composição.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { VISOES, checklistVisivel, type AbaDaViagem, type VisaoId } from '@/lib/visoes';
import { prontidao } from '@/lib/roteiroBlocks';
import { rulesSummary } from '@/lib/tripScope';

export type BlocoId =
  | 'hoje' | 'voo' | 'orcamento_resumo' | 'orcamento_linhas' | 'dia'
  | 'prontidao' | 'regras_destino' | 'checklist';

/** O que a composição guarda de cada bloco. Parâmetros sempre de lista fechada ou número. */
export interface BlocoRef {
  tipo: BlocoId;
  dia?: number;
  /** Só as composições prontas usam: o bloco chega aberto, sem a linha de cabeçalho. O agente não escolhe isso. */
  semCabecalho?: boolean;
}

export interface BlocoDef {
  id: BlocoId;
  icone: string;
  titulo: string;
  /**
   * 'corpo'   — cabeçalho de uma linha + corpo que abre;
   * 'linha'   — a linha diz tudo, não há o que abrir;
   * 'proprio' — o componente já chega recolhido numa linha (regras do destino).
   */
  forma: 'corpo' | 'linha' | 'proprio';
  linha: (trip: any, ref: BlocoRef, agora: Date) => string | null;
}

const brl = (v: number) => `R$ ${Math.round(v).toLocaleString('pt-BR')}`;

export const BLOCOS: Record<BlocoId, BlocoDef> = {
  hoje: {
    id: 'hoje', icone: '📍', titulo: 'Hoje', forma: 'corpo',
    linha: (trip, _r, agora) => VISOES.hoje.ler(trip, {}, agora)?.linha ?? null,
  },
  voo: {
    id: 'voo', icone: '✈️', titulo: 'Voo', forma: 'corpo',
    linha: (trip, _r, agora) => {
      const d = VISOES.voo.ler(trip, {}, agora);
      return d && d.estado !== 'sem' ? d.linhas[0] ?? null : null;
    },
  },
  orcamento_resumo: {
    id: 'orcamento_resumo', icone: '💰', titulo: 'Orçamento', forma: 'corpo',
    linha: (trip, _r, agora) => { const d = VISOES.orcamento.ler(trip, {}, agora); return d ? VISOES.orcamento.texto(d) : null; },
  },
  orcamento_linhas: {
    id: 'orcamento_linhas', icone: '🧾', titulo: 'Por categoria', forma: 'corpo',
    linha: (trip, _r, agora) => {
      const cats = (VISOES.orcamento.ler(trip, {}, agora)?.categorias ?? []).filter((c) => c.value > 0);
      if (cats.length === 0) return null;
      const maior = cats.reduce((a, b) => (b.value > a.value ? b : a));
      return `${cats.length === 1 ? '1 categoria' : `${cats.length} categorias`} a confirmar · a maior é ${maior.label} (${brl(maior.value)})`;
    },
  },
  dia: {
    id: 'dia', icone: '🗓️', titulo: 'Roteiro do dia', forma: 'corpo',
    linha: (trip, r, agora) => { const d = VISOES.dia.ler(trip, { dia: r.dia }, agora); return d && d.ok ? VISOES.dia.texto(d) : null; },
  },
  prontidao: {
    id: 'prontidao', icone: '🎯', titulo: 'Prontidão', forma: 'linha',
    linha: (trip) => {
      if (!trip) return null;
      const r = prontidao(trip);
      return `${r.pct}% · ${r.done} de ${r.total} ${r.total === 1 ? 'reserva confirmada' : 'reservas confirmadas'}`;
    },
  },
  regras_destino: {
    id: 'regras_destino', icone: '📋', titulo: 'Regras do destino', forma: 'proprio',
    linha: (trip) => (trip ? rulesSummary(checklistVisivel(trip).rules) : null),
  },
  checklist: {
    id: 'checklist', icone: '✅', titulo: 'Checklist', forma: 'corpo',
    linha: (trip) => {
      if (!trip) return null;
      const { itens } = checklistVisivel(trip);
      return itens.length > 0 ? `${itens.filter((i) => i.checked).length} de ${itens.length} prontos` : null;
    },
  },
};

export const ehBloco = (t: unknown): t is BlocoId => typeof t === 'string' && Object.prototype.hasOwnProperty.call(BLOCOS, t);

/** Uma visão pronta = uma composição já montada. `aba` é a tela clássica que completa o painel, quando há. */
export interface ComposicaoPronta { blocos: (p: { dia?: number }) => BlocoRef[]; aba?: AbaDaViagem; rotuloAba?: string }

export const COMPOSICOES_PRONTAS: Record<VisaoId, ComposicaoPronta> = {
  hoje: { blocos: () => [{ tipo: 'hoje' }] },
  voo: { blocos: () => [{ tipo: 'voo' }] },
  orcamento: { blocos: () => [{ tipo: 'orcamento_resumo' }, { tipo: 'orcamento_linhas' }] },
  dia: { blocos: (p) => [{ tipo: 'dia', dia: p.dia }] },
  // A prontidão já vai no texto da mensagem: repetir em caixa era a duplicação do print de 22/12.
  preparacao: { blocos: () => [{ tipo: 'regras_destino' }, { tipo: 'checklist', semCabecalho: true }], aba: 'preparacao', rotuloAba: 'Abrir a preparação completa' },
};

/** Só os blocos que têm o que mostrar nesta viagem, na ordem pedida, sem repetição. */
export function blocosComDado(refs: BlocoRef[], trip: any, agora: Date): BlocoRef[] {
  const vistos = new Set<string>();
  return refs.filter((r) => {
    if (!ehBloco(r?.tipo)) return false;
    const chave = `${r.tipo}:${r.dia ?? ''}`;
    if (vistos.has(chave)) return false;
    vistos.add(chave);
    return BLOCOS[r.tipo].linha(trip, r, agora) !== null;
  });
}
