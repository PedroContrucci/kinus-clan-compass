// M40b-2 — dia da chegada: item antes do check-in NÃO é conflito (decisão do Pedro, 14/12/2026).
// Hotel costuma guardar as malas, e o check-in pode ficar para depois. Em vez de alerta, a linha do check-in
// ganha uma dica de como proceder. Arquivo puro e SEM imports: a tela e o PDF leem daqui.

/** Texto público (Rachel revisa). Sugestão, não promessa sobre o hotel. */
export const DICA_CHECKIN = 'Chegou antes do check-in? Peça para guardar as malas na recepção e siga o roteiro; o check-in pode ficar para depois.';

const HORA = /^\d{1,2}:\d{2}/;
const min = (t: unknown): number => {
  const s = String(t ?? '');
  return HORA.test(s) ? Number(s.split(':')[0]) * 60 + Number(s.split(':')[1].slice(0, 2)) : -1;
};
const isSlot = (id: unknown) => /-slot-/.test(String(id ?? ''));

/** A dica cabe quando o dia tem check-in com hora e algum passeio ou refeição começa antes dele. */
export function pedeDicaCheckin(activities: ReadonlyArray<{ id?: unknown; time?: unknown }> | null | undefined): boolean {
  const list = Array.isArray(activities) ? activities : [];
  const ci = list.find((a) => /-slot-checkin$/.test(String(a?.id ?? '')));
  const ciMin = min(ci?.time);
  if (ciMin < 0) return false;
  return list.some((a) => a && !isSlot(a.id) && min(a.time) >= 0 && min(a.time) < ciMin);
}

/** A linha `id` é o check-in de um dia que pede a dica? */
export const dicaCheckinDe = (id: unknown, activities: ReadonlyArray<{ id?: unknown; time?: unknown }> | null | undefined): string | null =>
  /-slot-checkin$/.test(String(id ?? '')) && pedeDicaCheckin(activities) ? DICA_CHECKIN : null;
