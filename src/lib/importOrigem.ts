// M40b-1 — trava de origem: o que entra na viagem importada tem de estar ESCRITO no texto do usuário.
// Conferência pela máquina, sem modelo. Nasceu da rodada de 14/12/2026: com os campos de alternativa (M40a),
// o agente passou a acrescentar lugares do catálogo que o usuário não escreveu.
// Arquivo puro e SEM imports.
//
// Regra de prudência: barrar um lugar do usuário por engano é pior do que deixar passar um acrescentado.
// Por isso um nome só é dado como AUSENTE quando NENHUMA palavra distintiva dele aparece no texto.

const fold = (s: string): string =>
  String(s ?? '').toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[̀-ͯ]/g, '');

const wordsIn = (folded: string): string[] => folded.match(/[a-z0-9]+/g) ?? [];

/** Palavras que não distinguem um lugar de outro (tipo de lugar, refeição, período, ligação). */
const GENERICAS = new Set([
  'restaurante', 'restaurant', 'museu', 'museum', 'praia', 'parque', 'jardim', 'cafe', 'cafeteria', 'cervejaria',
  'confeitaria', 'padaria', 'pastelaria', 'mercado', 'market', 'praca', 'centro', 'hotel', 'almoco', 'jantar', 'lanche',
  'passeio', 'visita', 'manha', 'tarde', 'noite', 'para', 'pela', 'pelo', 'pelas', 'pelos', 'como', 'entre', 'sobre',
]);

export interface AlvoTexto { words: Set<string>; compact: string }
export interface TextoIndexado {
  /** Texto de cada dia ("Dia 1", "Dia 2"…). Vazio quando o texto não se reparte por dia. */
  dias: Map<number, AlvoTexto>;
  todo: AlvoTexto;
  repartido: boolean;
  /** Texto curto demais para servir de origem (ex.: o roteiro não está na conversa). */
  vazio: boolean;
}

const alvoDe = (folded: string): AlvoTexto => {
  const w = wordsIn(folded);
  return { words: new Set(w), compact: w.join('') };
};

// "Dia 1", "DIA 2 —", "## Dia 3", "**Dia 4**", "Day 5:". Não casa "Dia 11/01" (data) nem "dia 2 adultos".
const CABECALHO = /^[\s#*_>\-–—•·]*(?:dia|day)\s*(\d{1,2})(?![\d/.])(?=\s*(?:$|[\s:()\-–—*_.,]))/;

/** Indexa o texto do usuário: por dia, quando ele traz cabeçalhos de dia, e inteiro. */
export function indexarTexto(texto: unknown): TextoIndexado {
  const raw = typeof texto === 'string' ? texto : '';
  const folded = fold(raw);
  const todo = alvoDe(folded);
  const partes = new Map<number, string[]>();
  let atual: number | null = null;
  for (const linha of folded.split(/\r?\n/)) {
    const m = CABECALHO.exec(linha);
    if (m) {
      const n = Number(m[1]);
      if (n >= 1 && n <= 31 && !/^[\s#*_>\-–—•·]*(?:dia|day)\s*\d{1,2}\s+(?:adult|crianc|pesso|noite|dias)/.test(linha)) atual = n;
    }
    if (atual !== null) partes.set(atual, [...(partes.get(atual) ?? []), linha]);
  }
  // Só confia na repartição com 2+ dias e o dia 1 presente; senão, vale o texto inteiro.
  const repartido = partes.size >= 2 && partes.has(1);
  const dias = new Map<number, AlvoTexto>();
  if (repartido) for (const [n, linhas] of partes) dias.set(n, alvoDe(linhas.join('\n')));
  return { dias, todo, repartido, vazio: todo.compact.length < 40 };
}

const semParenteses = (nome: string) => nome.replace(/\([^)]*\)/g, ' ');

/**
 * O lugar (por qualquer um dos `nomes`: o que o agente enviou e o do catálogo) aparece no alvo?
 * `comParenteses`: conta também o que está entre parênteses ("Pão de Açúcar (bondinho)").
 * `ignorar`: palavras do destino ("lisboa", "rio", "janeiro"), que aparecem em qualquer dia.
 */
export function estaNoTexto(nomes: string[], alvo: AlvoTexto, ignorar: Set<string> = new Set(), comParenteses = false): boolean {
  const bases = nomes.filter((n) => typeof n === 'string' && n.trim()).map((n) => fold(comParenteses ? n : semParenteses(n)));
  if (bases.length === 0) return true;
  const distintivas = bases.flatMap(wordsIn).filter((t) => t.length >= 4 && !GENERICAS.has(t) && !ignorar.has(t));
  if (distintivas.length > 0) return distintivas.some((t) => alvo.words.has(t));
  // Nome sem palavra distintiva ("Bar do Zé", "MAR"): compara o nome inteiro, compactado.
  const compactos = bases.map((b) => wordsIn(b).join('')).filter((c) => c.length >= 3);
  if (compactos.length === 0) return true; // curto demais para julgar: presente
  return compactos.some((c) => alvo.compact.includes(c));
}

/** Palavras do destino, para não contarem como evidência. */
export const palavrasDoDestino = (destino: unknown): Set<string> => new Set(wordsIn(fold(String(destino ?? ''))).filter((t) => t.length >= 3));

/**
 * Tudo o que o USUÁRIO escreveu na conversa (o roteiro pode ter vindo numa mensagem anterior à que disparou
 * a importação), mais a mensagem atual. Corta pelo fim quando passa do teto.
 */
export function textoDoUsuario(messages: readonly { role?: unknown; content?: unknown }[], atual?: unknown, max = 40000): string {
  const partes = (Array.isArray(messages) ? messages : [])
    .filter((m) => m && m.role === 'user' && typeof m.content === 'string' && m.content.trim())
    .map((m) => String(m.content));
  const agora = typeof atual === 'string' ? atual : '';
  if (agora.trim() && partes[partes.length - 1] !== agora) partes.push(agora);
  return partes.join('\n\n').slice(-max);
}
