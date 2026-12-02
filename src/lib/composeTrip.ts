// composeTrip (M31c) — o roteiro de uma viagem criada pelo chat é composto pelo kinu-ai (modo "compor"),
// encaixado pelo MESMO caminho da importação (applyImportedDays), com o motor como reserva.
// Nunca lança: qualquer falha devolve o rascunho do motor intacto + `composedBy:"motor"` + o motivo.
// `composedBy` ("agente" | "motor") entra por index signature do StoredTrip, fora de src/types/trip.ts.
import { supabase } from '@/integrations/supabase/client';
import { kinuAuthHeaders } from '@/lib/kinuAuthHeader';
import { agentCity } from '@/lib/destinationPicker';
import { tripFacts, tripFactsText } from '@/lib/tripFacts';
import { applyImportedDays, matchKey, matchPlace, type ImportDay } from '@/lib/importItinerary';
import type { StoredTrip } from '@/lib/tripStore';

export const COMPOSE_TIMEOUT_MS = 30_000;
export const MIN_ITENS_POR_DIA = 2;

export type ComposedBy = 'agente' | 'motor';
export interface ComposeOutcome { trip: StoredTrip; composedBy: ComposedBy; motivo?: string; ms: number }

class ComposeTimeout extends Error {}

const hhmm = (t: unknown): number => {
  const m = String(t ?? '').match(/^(\d{1,2}):(\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : -1;
};
const dayDiff = (a: string, b: string) => Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / 86_400_000);

/** Mesmo cliente e mesmos cabeçalhos do chat; 30 s no total (invoke.timeout + signal + corrida com o próprio relógio). */
async function callCompose(body: Record<string, unknown>): Promise<unknown> {
  const ctl = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limite = new Promise<never>((_, reject) => {
    timer = setTimeout(() => { ctl.abort(); reject(new ComposeTimeout()); }, COMPOSE_TIMEOUT_MS);
  });
  try {
    const call = (async () => {
      const headers = await kinuAuthHeaders();
      const { data, error } = await supabase.functions.invoke('kinu-ai', { headers, body, signal: ctl.signal, timeout: COMPOSE_TIMEOUT_MS });
      if (error) throw error;
      return data as unknown;
    })();
    call.catch(() => undefined); // se o limite vencer, a rejeição tardia não vira "unhandled"
    return await Promise.race([call, limite]);
  } finally {
    clearTimeout(timer);
  }
}

interface Entry { hora: string; nome: string }

export async function composeDraft(stored: StoredTrip, pedido?: string): Promise<ComposeOutcome> {
  const t0 = Date.now();
  const motor = (motivo: string): ComposeOutcome => ({ trip: { ...stored, composedBy: 'motor' }, composedBy: 'motor', motivo, ms: Date.now() - t0 });
  try {
    const city = stored.destination;
    if (!agentCity(city)) return motor('cidade_fora_do_catalogo');
    const facts = tripFacts(stored);
    const diasFatos = facts.dias.map((d) => d.data);
    if (!diasFatos.length) return motor('sem_dias');

    const body: Record<string, unknown> = { mode: 'compor', destino: city, fatos: tripFactsText(facts) };
    if (pedido && pedido.trim()) body.pedido = pedido.trim().slice(0, 2000);
    let data: unknown;
    try { data = await callCompose(body); } catch (e) { return motor(e instanceof ComposeTimeout ? 'timeout' : 'erro'); }

    const resp = data as { ok?: unknown; motivo?: unknown; dias?: unknown } | null;
    if (!resp || resp.ok !== true || !Array.isArray(resp.dias)) return motor(typeof resp?.motivo === 'string' && resp.motivo ? resp.motivo : 'resposta_nao_ok');
    const dias = resp.dias as Array<{ data?: unknown; itens?: unknown }>;
    if (!dias.length || dias.some((d) => typeof d?.data !== 'string' || !diasFatos.includes(d.data) || !Array.isArray(d.itens))) return motor('datas_nao_batem');

    // Filtro (R10 + decisão 2): só reconhecido, sem repetir lugar, dia fechado e janela de chegada saem ANTES do encaixe.
    const primeiro = diasFatos[0];
    const chegadaMin = hhmm(facts.janelas.chegadaPrimeiroItemAPartirDe);
    const vistos = new Set<string>();
    const porData = new Map<string, Entry[]>();
    for (const d of dias) {
      const data0 = d.data as string;
      const fatoDia = facts.dias.find((x) => x.data === data0);
      const list = porData.get(data0) ?? [];
      for (const it of d.itens as Array<{ hora?: unknown; nome?: unknown }>) {
        const m = matchPlace(String(it?.nome ?? ''), city);
        if (m.kind !== 'reconhecido') continue;
        const key = matchKey(m.item.name);
        if (vistos.has(key)) continue;
        if (fatoDia?.fechados.includes(m.item.name)) continue;
        if (data0 === primeiro && chegadaMin >= 0 && hhmm(it?.hora) >= 0 && hhmm(it?.hora) < chegadaMin) continue;
        vistos.add(key);
        list.push({ hora: String(it.hora), nome: m.item.name });
      }
      porData.set(data0, list);
    }
    const montar = (): ImportDay[] => [...porData.entries()].sort(([a], [b]) => a.localeCompare(b))
      .map(([d, itens]) => ({ dia: dayDiff(primeiro, d) + 1, itens: itens.map((i) => ({ nome: i.nome, hora: i.hora })) }));

    // Encaixe pela importação; o que ele marcar "dia fechado" ou "fora da janela" sai (não aparece com aviso) e reencaixa.
    let res = applyImportedDays(stored, montar());
    for (let volta = 0; volta < 3 && res.ok; volta++) {
      const marcados = [...res.resumo.emDiaFechado, ...res.resumo.foraDaJanela];
      if (!marcados.length) break;
      for (const mk of marcados) {
        const l = porData.get(mk.data);
        if (l) porData.set(mk.data, l.filter((i) => i.nome !== mk.nome));
      }
      res = applyImportedDays(stored, montar());
    }
    if (!res.ok) return motor('encaixe_falhou');
    if (res.resumo.emDiaFechado.length || res.resumo.foraDaJanela.length || res.resumo.livres.length) return motor('encaixe_sujo');
    if (res.resumo.reconhecidos.length / dias.length < MIN_ITENS_POR_DIA) return motor('composicao_rala');

    const trip = { ...res.trip, composedBy: 'agente' } as StoredTrip;
    delete (trip as Record<string, unknown>).importedFrom; // roteiro do KINU, não do usuário
    return { trip, composedBy: 'agente', ms: Date.now() - t0 };
  } catch {
    return motor('erro');
  }
}
