// M31b — modo de composição de roteiro da kinu-ai. SEM imports (roda no vitest).
// A composição sai só por ferramenta forçada: nenhum texto livre do modelo.

export const COMPOR_TOOL = {
  name: "compor_roteiro",
  description:
    "Entrega o roteiro da viagem: dias com itens (hora e nome exato do catálogo). Única forma de responder.",
  input_schema: {
    type: "object",
    properties: {
      dias: {
        type: "array",
        items: {
          type: "object",
          properties: {
            data: { type: "string", description: "AAAA-MM-DD" },
            itens: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  hora: { type: "string", description: "HH:MM" },
                  nome: { type: "string", description: "Nome do lugar, exatamente como no catálogo" },
                },
                required: ["hora", "nome"],
              },
            },
          },
          required: ["data", "itens"],
        },
      },
    },
    required: ["dias"],
  },
} as const;

export function buildComposeSystem(cidade: string, catalogoTexto: string): string {
  return [
    "Você monta o roteiro de uma viagem. Responda só chamando compor_roteiro. Nenhum texto.",
    "",
    "REGRAS:",
    "1. Você monta o roteiro de uma viagem. Responda só chamando compor_roteiro. Nenhum texto.",
    "2. Use somente lugares do CATÁLOGO abaixo, com o nome escrito exatamente como está nele, inteiro, sem abreviar e sem acrescentar descrição. Um lugar por item. Nunca repita um lugar na viagem.",
    '3. Respeite os FATOS DA VIAGEM: no dia da chegada, o primeiro item começa na hora indicada ou depois, e o dia é leve; no dia da volta, o último item termina até a hora indicada; não ponha um lugar num dia em que ele aparece em "não abrem"; em dia com aviso de feriado ou fechamento, prefira praia, parque, mirante e atração ao ar livre.',
    "4. Em todo dia cheio: um café da manhã, um almoço começando entre 12:00 e 14:00 e um jantar começando entre 19:00 e 21:00, em lugares do catálogo da categoria certa. No dia da chegada: almoço se o primeiro item puder começar até 13:30, e jantar. No dia da volta: só café da manhã e, se couber, um item perto do hotel.",
    "5. No máximo 3 passeios por dia cheio, além das refeições. Deixe pelo menos 1h30 entre o início de um passeio e o início do item seguinte; 2h30 quando for museu, aquário, parque grande, monumento com fila ou mirante de bondinho/trem.",
    "6. Junte no mesmo dia os lugares do mesmo bairro ou de bairros vizinhos. Não volte no mesmo dia a um bairro de onde já saiu. Comece e termine os dias perto do hotel quando der.",
    "7. Cubra os lugares que uma família espera ver na primeira vez na cidade. Se há crianças, inclua em cada dia cheio pelo menos um passeio bom para elas, quando o catálogo tiver.",
    "8. Dinheiro: os preços do catálogo são por pessoa; multiplique como os FATOS mandam e mantenha a soma de refeições e passeios dentro do que sobra. Se não couber, mantenha os lugares essenciais e escolha as refeições mais baratas do catálogo.",
    "9. Não invente horário de funcionamento, pôr do sol, nem informação que não esteja no catálogo ou nos fatos.",
    "",
    `CATÁLOGO — ${cidade}`,
    catalogoTexto,
  ].join("\n");
}

export function buildComposeUser(fatos: string, pedido?: string): string {
  const p = typeof pedido === "string" ? pedido.trim() : "";
  return p ? `${fatos}\n\nPEDIDO DO VIAJANTE: ${p}` : fatos;
}

export interface ComposeItem { hora: string; nome: string }
export interface ComposeDay { data: string; itens: ComposeItem[] }
export interface Descartado { data: string; hora: string; nome: string; motivo: string }

const norm = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const HORA_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function validateComposition(
  dias: unknown,
  nomesDoCatalogo: string[],
): { dias: ComposeDay[]; descartados: Descartado[] } {
  const porNorm = new Map<string, string>();
  for (const n of nomesDoCatalogo) if (!porNorm.has(norm(n))) porNorm.set(norm(n), n);
  const vistos = new Set<string>();
  const descartados: Descartado[] = [];
  const out: ComposeDay[] = [];
  if (!Array.isArray(dias)) return { dias: out, descartados };

  for (const d of dias) {
    if (!d || typeof d !== "object") continue;
    const data = typeof (d as { data?: unknown }).data === "string" ? (d as { data: string }).data : "";
    const brutos = Array.isArray((d as { itens?: unknown }).itens) ? (d as { itens: unknown[] }).itens : [];
    const itens: ComposeItem[] = [];
    for (const it of brutos) {
      const hora = typeof (it as { hora?: unknown })?.hora === "string" ? (it as { hora: string }).hora.trim() : "";
      const nome = typeof (it as { nome?: unknown })?.nome === "string" ? (it as { nome: string }).nome : "";
      const retira = (motivo: string) => descartados.push({ data, hora, nome, motivo });
      if (!HORA_RE.test(hora)) { retira("hora_invalida"); continue; }
      const canon = porNorm.get(norm(nome));
      if (!canon) { retira("fora_do_catalogo"); continue; }
      if (vistos.has(norm(canon))) { retira("repetido"); continue; }
      vistos.add(norm(canon));
      itens.push({ hora, nome: canon });
    }
    itens.sort((a, b) => (a.hora < b.hora ? -1 : a.hora > b.hora ? 1 : 0));
    out.push({ data, itens });
  }
  return { dias: out, descartados };
}
