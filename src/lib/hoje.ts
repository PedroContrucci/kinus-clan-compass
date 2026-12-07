// M35 — "hoje": funções puras do cartão do dia. Sem I/O; `agora` sempre por parâmetro.
// Data do aparelho (local). Nunca new Date(string): slice(0,10) contra format(agora).
import { addDays, format, parseISO } from 'date-fns';
import { durationMinutesOf } from '@/lib/itineraryValidator';

export interface ItemHoje {
  id: string; time: string; name: string; duration?: string; doneAt?: string; [k: string]: unknown;
}
export interface DiaHoje<T extends ItemHoje = ItemHoje> { n: number; m: number; dia: { day: number; activities: T[] }; itens: T[] }

const ymd = (d: Date) => format(d, 'yyyy-MM-dd');
const toMin = (t: unknown) => {
  const m = String(t ?? '').match(/^(\d{1,2}):(\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : 0;
};

/** Dia da viagem cuja data é hoje (com N de M), ou null. Dia sem `date`: startDate + (day − 1). */
export function diaDeHoje(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  trip: { days?: any[]; startDate?: unknown } | null | undefined, agora: Date,
): DiaHoje | null {
  const days = trip?.days;
  if (!Array.isArray(days) || days.length === 0) return null;
  const hoje = ymd(agora);
  for (let i = 0; i < days.length; i++) {
    const d = days[i];
    const n = typeof d?.day === 'number' ? d.day : i + 1;
    let data: string | null = null;
    if (typeof d?.date === 'string' && d.date.length >= 10) data = d.date.slice(0, 10);
    else if (trip?.startDate) {
      const s = parseISO(String(trip.startDate).slice(0, 10));
      if (!isNaN(s.getTime())) data = ymd(addDays(s, n - 1));
    }
    if (data === hoje) {
      const itens = (Array.isArray(d.activities) ? d.activities : []).slice().sort((a: ItemHoje, b: ItemHoje) => toMin(a.time) - toMin(b.time));
      return { n, m: days.length, dia: d, itens };
    }
  }
  return null;
}

/** 1º item NÃO feito cujo fim (hora + duração, mín. 30 min) ainda não passou. null = "Dia concluído". */
export function destaqueDoDia(itens: ItemHoje[], agora: Date): { id: string; rotulo: 'Agora' | 'Próximo' } | null {
  const now = agora.getHours() * 60 + agora.getMinutes();
  for (const it of itens) {
    if (it.doneAt) continue;
    const ini = toMin(it.time);
    const fim = ini + Math.max(durationMinutesOf(it.duration), 30);
    if (fim > now) return { id: it.id, rotulo: ini <= now ? 'Agora' : 'Próximo' };
  }
  return null;
}

/** "1.5h" → "1h30", "0.5h" → "30 min", "2h" → "2h"; ilegível volta como veio. */
export function duracaoLegivel(d: unknown): string {
  const m = durationMinutesOf(d);
  if (m <= 0) return String(d ?? '');
  if (m < 60) return `${m} min`;
  return m % 60 === 0 ? `${m / 60}h` : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`;
}

/** Mesmos casos em que o ActivityDetailDrawer (:102) oculta o mapa; mesma URL (:328). */
export function mapaUrl(name: string, cidade: string): string | null {
  const clean = (name || '').replace(/^(Jantar|Almoço|Café|Café da manhã):\s*/i, '').replace(/\s*\(.*?\)/g, '').trim();
  const l = clean.toLowerCase();
  if (!clean || ['check-in', 'check-out', 'transfer', 'voo', 'aeroporto', 'room service', 'café da manhã', 'descanso'].some((k) => l.includes(k))) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${clean}, ${cidade}`)}`;
}

/** "Hoje · dia 4 de 6 · Próximo 08:00 Nome" — a linha única do cartão, da visão e (cópia) da função alertas. null = hoje fora da viagem. */
export function linhaHoje(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  trip: { days?: any[]; startDate?: unknown } | null | undefined, agora: Date,
): string | null {
  const hoje = diaDeHoje(trip, agora);
  if (!hoje) return null;
  const destaque = destaqueDoDia(hoje.itens, agora);
  const item = destaque ? hoje.itens.find((i) => i.id === destaque.id) : undefined;
  const fim = item && destaque ? `${destaque.rotulo} ${item.time} ${item.name}` : 'Dia concluído';
  return `Hoje · dia ${hoje.n} de ${hoje.m} · ${fim}`;
}

/** M36e: um dia QUALQUER do roteiro. Data pela mesma conta do cabeçalho da aba Roteiro (Viagens.tsx: day.date, senão startDate + dia − 1). */
export function diaDoRoteiro(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  trip: { days?: any[]; startDate?: unknown } | null | undefined, n: number,
): { n: number; m: number; data: Date | null; itens: ItemHoje[] } | null {
  const days = trip?.days;
  if (!Array.isArray(days) || days.length === 0) return null;
  const i = days.findIndex((d, k) => (typeof d?.day === 'number' ? d.day : k + 1) === n);
  if (i < 0) return null;
  const d = days[i];
  let data: Date | null = null;
  if (d?.date) data = parseISO(String(d.date).slice(0, 10));
  else if (trip?.startDate) data = addDays(parseISO(String(trip.startDate).slice(0, 10)), n - 1);
  if (data && isNaN(data.getTime())) data = null;
  const itens = (Array.isArray(d.activities) ? d.activities : []).slice().sort((a: ItemHoje, b: ItemHoje) => toMin(a.time) - toMin(b.time));
  return { n, m: days.length, data, itens };
}
