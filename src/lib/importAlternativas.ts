// M40a — alternativas de um roteiro importado ("X ou Y", "caso chova, Y", "plano B: Y").
// Alternativa NÃO é atividade: não ocupa horário e não soma ao orçamento. Fica guardada por fora do tipo:
//   • no item principal: `activity.alternativas`;
//   • na viagem, por data, quando a metade principal não tem lugar nomeado: `trip.opcoesImportadas`.
// Arquivo puro e SEM imports: tripStore, tela, PDF e painéis leem daqui.

export interface ImportedAlt { nome: string; catalogId?: string; nomeCatalogo?: string; custoRef?: number }
export interface ImportedDayOption extends ImportedAlt { data: string; periodo?: string }

const MAX_NOME = 80;
const MAX_POR_ITEM = 3;
const MAX_POR_VIAGEM = 40;

const str = (x: unknown): string => (typeof x === 'string' ? x.trim().slice(0, MAX_NOME) : '');

function cleanAlt(x: unknown): ImportedAlt | null {
  if (!x || typeof x !== 'object') return null;
  const r = x as Record<string, unknown>;
  const nome = str(r.nome);
  if (!nome) return null;
  const catalogId = str(r.catalogId);
  const nomeCatalogo = str(r.nomeCatalogo);
  const custo = Number(r.custoRef);
  return {
    nome,
    ...(catalogId ? { catalogId } : {}),
    ...(nomeCatalogo ? { nomeCatalogo } : {}),
    ...(Number.isFinite(custo) && custo > 0 ? { custoRef: Math.round(custo) } : {}),
  };
}

/** Alternativas guardadas num item (lista limpa; [] quando não há). */
export function alternativasOf(activity: unknown): ImportedAlt[] {
  const raw = (activity as { alternativas?: unknown } | null | undefined)?.alternativas;
  if (!Array.isArray(raw)) return [];
  return raw.map(cleanAlt).filter((a): a is ImportedAlt => a !== null).slice(0, MAX_POR_ITEM);
}

/** Opções guardadas na viagem (todas as datas). */
export function opcoesImportadasOf(trip: unknown): ImportedDayOption[] {
  const raw = (trip as { opcoesImportadas?: unknown } | null | undefined)?.opcoesImportadas;
  if (!Array.isArray(raw)) return [];
  const out: ImportedDayOption[] = [];
  for (const x of raw.slice(0, MAX_POR_VIAGEM)) {
    const alt = cleanAlt(x);
    const data = str((x as Record<string, unknown> | null)?.data);
    if (!alt || !/^\d{4}-\d{2}-\d{2}$/.test(data)) continue;
    const periodo = str((x as Record<string, unknown>).periodo);
    out.push({ ...alt, data, ...(periodo ? { periodo } : {}) });
  }
  return out;
}

/** Opções do dia `ymd` ("YYYY-MM-DD"). */
export function opcoesDoDia(trip: unknown, ymd: string | null | undefined): ImportedDayOption[] {
  if (!ymd) return [];
  return opcoesImportadasOf(trip).filter((o) => o.data === ymd);
}

const brl = (n: number) => `R$ ${Math.round(n).toLocaleString('pt-BR')}`;

const PERIODO: Record<string, string> = {
  cafe_da_manha: 'o café da manhã', manha: 'a manhã', almoco: 'o almoço', tarde: 'a tarde', jantar: 'o jantar', noite: 'a noite',
};

const corpo = (a: ImportedAlt) => `${a.nomeCatalogo || a.nome}${a.custoRef ? ` · ~${brl(a.custoRef)}, não somado` : ''}`;

/** "ou: Bar Lagoa · ~R$ 440, não somado" */
export const textoAlternativa = (a: ImportedAlt): string => `ou: ${corpo(a)}`;

/** "Opção para o jantar: Cervejaria Ramiro · ~R$ 800, não somado" */
export const textoOpcao = (o: ImportedDayOption): string =>
  `${o.periodo && PERIODO[o.periodo] ? `Opção para ${PERIODO[o.periodo]}` : 'Opção do dia'}: ${corpo(o)}`;

/** Quantas alternativas a viagem guarda (itens + opções do dia). */
export function contarAlternativas(trip: unknown): number {
  const days = (trip as { days?: unknown } | null | undefined)?.days;
  let n = opcoesImportadasOf(trip).length;
  if (Array.isArray(days)) {
    for (const d of days) for (const a of (Array.isArray((d as { activities?: unknown })?.activities) ? (d as { activities: unknown[] }).activities : [])) n += alternativasOf(a).length;
  }
  return n;
}
