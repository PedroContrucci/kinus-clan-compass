// usoEventos — os três fatos de uso que faltavam para a régua do beta (21/12):
// abriu a preparação, abriu o dia de hoje, perguntou ao agente.
//
// Nenhum deles leva conteúdo: nem o texto da pergunta, nem nome de lugar. A página de
// privacidade diz que as conversas não são guardadas, e isso continua verdade.
//
// INVARIANTE: nada aqui lança (mesmo compromisso do kinuEvents).
import { trackEvent, type EventProps } from '@/lib/kinuEvents';

export const EVT_PREP_OPENED = 'trip.prep_opened';
export const EVT_TODAY_OPENED = 'trip.today_opened';
export const EVT_ASKED = 'kinu_ai.asked';

/** De onde o fato veio: a tela clássica ou a conversa. */
export type FonteUso = 'aba' | 'inicio' | 'conversa';

const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const chaveUmaVezPorDia = (name: string, tripId: string, fonte: FonteUso, agora: Date) =>
  `kinu_evt:${name}:${tripId}:${fonte}:${ymd(agora)}`;

/**
 * Um evento por dia, por viagem, por fonte. A guarda vive no localStorage pelo mesmo motivo
 * do `kinu_ai.durante_opened`: o fato é "já contei hoje", não estado de tela.
 * Devolve `true` quando emitiu.
 */
export function trackUmaVezPorDia(
  name: string, tripId: string, fonte: FonteUso, props: EventProps = {}, agora: Date = new Date(),
): boolean {
  if (!tripId) return false;
  const key = chaveUmaVezPorDia(name, tripId, fonte, agora);
  try {
    if (localStorage.getItem(key)) return false;
    localStorage.setItem(key, '1');
  } catch { /* storage indisponível: melhor contar duas vezes que quebrar a tela */ }
  // `date` entra nas props de propósito: o emissor descarta o evento IDÊNTICO ao último, e sem
  // o dia a abertura de terça seria "a mesma" da de segunda quando nada aconteceu entre as duas.
  trackEvent(name, { trip_id: tripId, source: fonte, date: ymd(agora), ...props });
  return true;
}

/**
 * Uma pergunta ao agente. `n` é a ordem da pergunta na conversa; `t` (segundos) existe para
 * duas perguntas seguidas nunca serem o "mesmo evento" para o dedupe do emissor.
 */
export function trackPergunta(n: number, temViagem: boolean, agora: Date = new Date()): void {
  trackEvent(EVT_ASKED, { n, has_trip: temViagem, t: Math.floor(agora.getTime() / 1000) });
}
