// M22b-3 — importar_roteiro: montagem pura (sem rede, sem UI) usada pelo handler do agente e pelo cartão.
import { format, addDays } from 'date-fns';
import { agentCity, describeTravelers, nearestCatalogCities, planFromAgent, type AgentPlanParams } from '@/lib/destinationPicker';
import {
  buildImportedDraft, closedWeekdayOf, matchKey, matchPlace, IMPORT_LIMITS, IMPORT_PERIODS,
  type ImportDay, type ImportItem, type ImportOption, type ImportPeriod, type ImportResult, type ImportSummary,
} from '@/lib/importItinerary';
import { finishFlowTrip } from '@/lib/onboardingFlow';
import type { DraftTripDeps } from '@/lib/createTrip';
import type { StoredTrip } from '@/lib/tripStore';
import { estaNoTexto, indexarTexto, palavrasDoDestino } from '@/lib/importOrigem';

export const AGENT_IMPORT_LIMITS = { dias: 10, itensPorDia: 8, itens: 40 } as const;

export interface ImportAgentParams extends AgentPlanParams {
  dias?: {
    dia?: number;
    itens?: { hora?: string; nome?: string; tipo?: string; periodo?: string; alternativas?: unknown }[];
    /** M40a: alternativas do dia sem item principal nomeado. */
    opcoes?: unknown;
  }[];
  /** M40b-1: o que o USUÁRIO escreveu na conversa. Anexado pela frente (nunca pelo modelo); alimenta a trava de origem. */
  texto_origem?: unknown;
}

const ymdParts = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const ddmm = (s: unknown) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s ?? '')); return m ? `${m[3]}/${m[2]}` : '—'; };

// M40a: nomes de alternativa limpos, sem repetição, até o teto. Alternativa não conta nos 40 itens.
const cleanAltNames = (raw: unknown): string[] => {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const x of Array.isArray(raw) ? raw : []) {
    const nome = typeof x === 'string' ? x.trim().slice(0, IMPORT_LIMITS.nome) : '';
    const k = nome ? matchKey(nome) : '';
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(nome);
    if (out.length >= IMPORT_LIMITS.alternativasPorItem) break;
  }
  return out;
};
const cleanOptions = (raw: unknown): ImportOption[] => {
  const out: ImportOption[] = [];
  const seen = new Set<string>();
  for (const x of Array.isArray(raw) ? raw : []) {
    const r = (x && typeof x === 'object' ? x : {}) as { nome?: unknown; periodo?: unknown };
    const nome = typeof r.nome === 'string' ? r.nome.trim().slice(0, IMPORT_LIMITS.nome) : '';
    const k = nome ? matchKey(nome) : '';
    if (!k || seen.has(k)) continue;
    seen.add(k);
    const periodo = (IMPORT_PERIODS as readonly string[]).includes(String(r.periodo)) ? (r.periodo as ImportPeriod) : undefined;
    out.push({ nome, ...(periodo ? { periodo } : {}) });
    if (out.length >= IMPORT_LIMITS.opcoesPorDia) break;
  }
  return out;
};

/** Normaliza os dias do agente e corta em 10 dias / 8 por dia / 40 itens no total. */
export function normalizeImportDays(raw: unknown): { days: ImportDay[]; cut: boolean } {
  const list = Array.isArray(raw) ? raw : [];
  let cut = list.length > AGENT_IMPORT_LIMITS.dias;
  let total = 0;
  const days: ImportDay[] = [];
  for (const d of list.slice(0, AGENT_IMPORT_LIMITS.dias)) {
    if (!d || !Number.isInteger(d.dia) || !Array.isArray(d.itens)) continue;
    const valid = (d.itens as (ImportItem & { alternativas?: unknown })[]).filter((i) => i && typeof i.nome === 'string' && i.nome.trim());
    if (valid.length > AGENT_IMPORT_LIMITS.itensPorDia) cut = true;
    const itens: ImportItem[] = [];
    for (const i of valid.slice(0, AGENT_IMPORT_LIMITS.itensPorDia)) {
      if (total >= AGENT_IMPORT_LIMITS.itens) { cut = true; break; }
      const alternativas = cleanAltNames(i.alternativas);
      itens.push({ nome: i.nome.trim().slice(0, IMPORT_LIMITS.nome), hora: i.hora, tipo: i.tipo as ImportItem['tipo'], ...(i.periodo ? { periodo: i.periodo } : {}), ...(alternativas.length ? { alternativas } : {}) });
      total += 1;
    }
    const opcoes = cleanOptions((d as { opcoes?: unknown }).opcoes);
    days.push({ dia: d.dia, itens, ...(opcoes.length ? { opcoes } : {}) });
  }
  return { days, cut };
}

export interface ImportCardInfo { lines: string[]; cut: boolean }

// ── M40b-1: trava de origem ─────────────────────────────────────────────────
// Só entra o que está escrito no texto do usuário, no dia em que ele escreveu. Sem modelo.
export interface ForaDoTexto { dia: number; nome: string; tipo: 'item' | 'alternativa' | 'opcao' }
export interface TravaResult { days: ImportDay[]; fora: ForaDoTexto[]; ativa: boolean }

/**
 * • alternativa/opção ausente do texto do dia → descartada;
 * • item ausente do texto do dia → barrado se não aparece em lugar nenhum do texto, ou se é repetição de um
 *   item que já está no dia certo (o agente duplicou). Item só "mudado de dia" fica: o lugar é do usuário.
 * Trava de segurança: se barraria itens demais, o texto provavelmente não é a origem → não barra nada.
 */
export function travaDeOrigem(days: ImportDay[], texto: unknown, destino: unknown): TravaResult {
  const idx = indexarTexto(texto);
  if (idx.vazio) return { days, fora: [], ativa: false };
  const city = agentCity(String(destino ?? '')) ?? String(destino ?? '');
  const ignorar = palavrasDoDestino(city);
  for (const w of palavrasDoDestino(destino)) ignorar.add(w);
  const catalogName = (nome: string): string | null => {
    const m = matchPlace(nome, city);
    return m.kind === 'reconhecido' ? m.item.name : null;
  };
  const nomesDe = (nome: string) => { const c = catalogName(nome); return c ? [nome, c] : [nome]; };
  const chave = (nome: string) => matchKey(catalogName(nome) ?? nome);
  const alvoDoDia = (dia: number) => idx.dias.get(dia) ?? idx.todo;

  // 1ª passada: quais itens estão no dia certo.
  const noDia = new Map<ImportItem, boolean>();
  const ancorados = new Set<string>();
  let totalItens = 0;
  for (const d of days) for (const it of d.itens) {
    totalItens += 1;
    const ok = estaNoTexto(nomesDe(it.nome), alvoDoDia(d.dia), ignorar, true);
    noDia.set(it, ok);
    if (ok) ancorados.add(chave(it.nome));
  }
  const barrado = (it: ImportItem): boolean => {
    if (noDia.get(it)) return false;
    if (!estaNoTexto(nomesDe(it.nome), idx.todo, ignorar, true)) return true; // não está em lugar nenhum do texto
    return ancorados.has(chave(it.nome)); // está em outro dia E já entrou lá: repetição acrescentada
  };
  const itensBarrados = days.reduce((n, d) => n + d.itens.filter(barrado).length, 0);
  if (itensBarrados > Math.max(2, Math.floor(totalItens * 0.3))) return { days, fora: [], ativa: false };

  const fora: ForaDoTexto[] = [];
  const out: ImportDay[] = days.map((d) => {
    const alvo = alvoDoDia(d.dia);
    const itens: ImportItem[] = [];
    for (const it of d.itens) {
      if (barrado(it)) { fora.push({ dia: d.dia, nome: it.nome, tipo: 'item' }); continue; }
      const alts = (it.alternativas ?? []).filter((a) => {
        const ok = estaNoTexto(nomesDe(a), alvo, ignorar, false);
        if (!ok) fora.push({ dia: d.dia, nome: a, tipo: 'alternativa' });
        return ok;
      });
      const { alternativas: _drop, ...resto } = it;
      itens.push({ ...resto, ...(alts.length ? { alternativas: alts } : {}) });
    }
    const opcoes = (d.opcoes ?? []).filter((o) => {
      const ok = estaNoTexto(nomesDe(o.nome), alvo, ignorar, false);
      if (!ok) fora.push({ dia: d.dia, nome: o.nome, tipo: 'opcao' });
      return ok;
    });
    return { dia: d.dia, itens, ...(opcoes.length ? { opcoes } : {}) };
  });
  return { days: out, fora, ativa: true };
}

/** "2 lugares que não estão no seu texto ficaram de fora: A, B" (até 4 nomes, depois "e mais N"). */
export function linhaForaDoTexto(fora: ForaDoTexto[]): string | null {
  if (fora.length === 0) return null;
  const nomes = fora.slice(0, 4).map((f) => f.nome);
  const resto = fora.length - nomes.length;
  const lista = `${nomes.join(', ')}${resto > 0 ? ` e mais ${resto}` : ''}`;
  return fora.length === 1
    ? `1 lugar que não está no seu texto ficou de fora: ${lista}`
    : `${fora.length} lugares que não estão no seu texto ficaram de fora: ${lista}`;
}

/** Texto do cartão (sem construir a viagem): mesma regra de casamento da biblioteca. */
export function importCardLines(p: ImportAgentParams): ImportCardInfo {
  const norm = normalizeImportDays(p.dias);
  const cut = norm.cut;
  const trava = travaDeOrigem(norm.days, p.texto_origem, p.destino);
  const days = trava.days;
  const city = agentCity(String(p.destino ?? '')) ?? String(p.destino ?? '');
  const first = /^\d{4}-\d{2}-\d{2}$/.test(String(p.data_ida)) ? ymdParts(p.data_ida) : null;
  const used = new Set<string>();
  const sameDay = new Set<string>();
  let itens = 0, reconhecidos = 0, fechado = 0, alternativas = 0;
  // M40a: mesma conta da biblioteca (chave pelo nome do catálogo quando reconhecida; a âncora não conta).
  const altKey = (nome: string) => { const a = matchPlace(nome, city); return matchKey(a.kind === 'reconhecido' ? a.item.name : nome); };
  for (const d of days) alternativas += new Set((d.opcoes ?? []).map((o) => altKey(o.nome))).size;
  for (const d of days) for (const it of d.itens) {
    const m = matchPlace(it.nome, city);
    const key = m.kind === 'reconhecido' ? matchKey(m.item.name) : '';
    if (key && sameDay.has(`${d.dia}|${key}`)) continue; // M1: mesmo lugar no mesmo dia = um só
    itens += 1;
    if (it.alternativas?.length) {
      const seen = new Set<string>([key || matchKey(it.nome)]);
      for (const nome of it.alternativas) { const k = altKey(nome); if (!seen.has(k)) { seen.add(k); alternativas += 1; } }
    }
    if (key) sameDay.add(`${d.dia}|${key}`);
    if (m.kind !== 'reconhecido') continue;
    if (used.has(key)) continue;
    used.add(key);
    reconhecidos += 1;
    if (first && closedWeekdayOf({ id: m.item.id }, format(addDays(first, d.dia - 1), 'yyyy-MM-dd')) !== null) fechado += 1;
  }
  const origem = typeof p.origem === 'string' && p.origem.trim() ? ` · saindo de ${p.origem.trim()}` : '';
  const lines = [
    `Importar roteiro · ${p.destino ?? '—'} · ${ddmm(p.data_ida)} → ${ddmm(p.data_volta)} · ${describeTravelers(p)}${origem}`,
    `${days.length} dias · ${itens} itens · ${reconhecidos} reconhecidos no catálogo KINU · ${itens - reconhecidos} do seu roteiro`,
  ];
  if (alternativas > 0) lines.push(`${alternativas} ${alternativas === 1 ? 'alternativa guardada' : 'alternativas guardadas'} · fora do orçamento`);
  const foraLinha = linhaForaDoTexto(trava.fora); // M40b-1
  if (foraLinha) lines.push(foraLinha);
  if (fechado > 0) lines.push(`${fechado} em dia fechado`);
  if (cut) lines.push(`roteiro cortado em ${AGENT_IMPORT_LIMITS.itens} itens`);
  return { lines, cut };
}

export type AgentImportOutcome =
  | { ok: true; trip: StoredTrip; resumo: ImportSummary; cut: boolean; city: string; foraDoTexto: ForaDoTexto[] }
  | { ok: false; kind: 'fora_da_lista'; message: string }
  | { ok: false; kind: 'dados_incompletos'; message: string }
  | { ok: false; kind: 'erro'; message: string };

/** Handler puro: recusa fora da lista ANTES de qualquer casamento; erro tipado → nada criado. */
export async function buildAgentImport(p: ImportAgentParams, homeCity: unknown, deps: DraftTripDeps = {}): Promise<AgentImportOutcome> {
  const destino = String(p.destino ?? '').trim();
  if (!agentCity(destino)) {
    return {
      ok: false, kind: 'fora_da_lista',
      message: `Ainda não tenho catálogo de ${destino || 'essa cidade'}, então a importação não está disponível para ela. As mais próximas do catálogo verificado: ${nearestCatalogCities(destino).join(', ')}. Quer seguir com uma delas?`,
    };
  }
  const plan = planFromAgent(p, homeCity);
  if (!plan) return { ok: false, kind: 'dados_incompletos', message: 'Não consegui montar essa viagem — dados incompletos.' };
  const norm = normalizeImportDays(p.dias);
  const cut = norm.cut;
  const trava = travaDeOrigem(norm.days, p.texto_origem, destino); // M40b-1
  const r: ImportResult = await buildImportedDraft(plan.input, trava.days, deps);
  if ('erro' in r) return { ok: false, kind: 'erro', message: r.erro.message };
  const stored = finishFlowTrip(r.trip as unknown as StoredTrip, {
    cap: plan.cap, children: plan.children, originSource: plan.origin.source, createdVia: 'kinu',
  });
  return { ok: true, trip: stored, resumo: r.resumo, cut, city: plan.input.destinationCity, foraDoTexto: trava.fora };
}
