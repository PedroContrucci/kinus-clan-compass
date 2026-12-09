// supabase/functions/_shared/nameGuard.ts
// M37/M37b/M37c — guarda de nomes próprios na saída do kinu-ai. MARCA, nunca troca a resposta.
// Extrai candidatos a nome próprio do texto do MODELO e confere contra as fontes
// que o modelo tinha (catálogo, <trip_context>, <account_context>, resultado de
// ferramenta, mensagens do usuário). Não chama modelo, não altera resposta, não lança.
// Sem imports (roda no Node/vitest e no Deno).
//
// Limites conhecidos: confere NOME, não FATO. Nome permitido em lugar errado
// ("filial da Confeitaria Colombo no Santos Dumont") passa; conselho de memória sem
// nome próprio passa; palavra solta que é parte de outro nome do catálogo
// ("Azul" ~ "Pavão Azul") passa.

export type GuardOutcome = "clean" | "marked";

export interface GuardResult {
  outcome: GuardOutcome;
  /** Candidatos não verificados, distintos, na ordem do texto (como o modelo escreveu). */
  flagged: string[];
}

// Artigos e preposições saem dos DOIS lados antes de comparar
// ("Transfer para o Aeroporto" == "Transfer para Aeroporto").
const STOP = new Set(["o", "a", "os", "as", "de", "do", "da", "dos", "das", "para", "pra", "no", "na", "em", "e"]);
const CONNECTORS = new Set(["de", "da", "do", "das", "dos", "e", "di", "del", "la", "le", "of", "the"]);

// Palavras comuns que aparecem com maiúscula (início de frase, estado, calendário).
const COMMON = new Set([
  "kinu", "google", "places", "cla", "brasil", "brazil", "europa", "caribe", "america", "asia",
  "segunda", "terca", "quarta", "quinta", "sexta", "sabado", "domingo",
  "janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
  "dia", "hoje", "amanha", "ontem", "olha", "so", "essa", "esse", "isso", "mas", "se", "com", "por", "sim", "nao",
  "claro", "fica", "posso", "quer", "quando", "onde", "como", "qual", "quais", "tem", "tenho", "te", "me", "aqui", "ai", "ok",
  "uma", "um", "ver", "vai", "vou", "dica", "dicas", "depois", "antes", "durante", "agora", "atencao", "cuidado", "importante",
  "resumindo", "sobre", "ainda", "nada", "tudo", "bora", "beleza", "entao", "lembrando", "considerando", "pelo", "pela",
  "seu", "sua", "seus", "suas", "bom", "boa", "duas", "dois", "tres", "fora", "dentro", "pronto", "pode", "precisa",
  "confirma", "confirmado", "pendente", "voce", "voces", "estou", "estamos", "sera", "foi", "era", "ate", "mais", "menos",
  "perto", "longe", "cedo", "tarde", "noite", "manha", "almoco", "jantar", "cafe",
]);
// Siglas curtas em caixa-alta que NÃO são lugar. Caixa-alta de 5+ letras (CONFIRMADO, PENDENTE) é ignorada por regra.
const CAPS_OK = new Set(["KINU", "EUA", "OK", "NAO", "DIA", "SEM", "SIM", "USD", "BRL", "EUR", "GPS", "PIX", "UTC", "VISA", "TUDO", "PDF", "SMS", "WIFI", "ATM", "IATA"]);

export function normName(s: string): string {
  return String(s)
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[’`´]/g, "'")
    .replace(/[^a-z0-9' ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Normaliza e tira artigos/preposições. */
export function keyOf(s: string): string {
  return normName(s).split(" ").filter((t) => t && !STOP.has(t)).join(" ");
}

function isSentenceStart(raw: string): boolean {
  // início do texto, depois de . ! ? : … ou quebra de linha; aceita marcador de lista,
  // negrito, aspas e emoji entre o fim da frase anterior e a palavra.
  return /(^|[.!?…:]\s+|\n\s*)(?:[*_"“(]|\p{Extended_Pictographic}|️|\u200D|[0-9#*]\uFE0F?\u20E3|\s)*(?:(?:[-•]|\d+[.)])\s*)?(?:[*_"“(]|\p{Extended_Pictographic}|️|\u200D|[0-9#*]\uFE0F?\u20E3|\s)*$/u.test(raw);
}

// M37b (b): utilidades e serviços públicos. O candidato só passa se TODOS os tokens
// (fora artigos/preposições) estiverem aqui: "Polícia Civil" passa, "Hospital Civil" não.
const UTIL_TOKENS = new Set([
  "google", "maps", "uber", "99", "waze", "whatsapp", "samu", "bombeiros", "corpo", "upa", "policia", "militar", "civil",
  "defesa", "consulado", "embaixada", "delegacia", "pronto", "socorro", "federal", "cvv",
]);
// M37c: palavra genérica na frente de um nome das fontes ("Aeroporto de Lisboa").
const GENERIC_HEAD = new Set(["aeroporto", "centro", "cidade", "regiao"]);
// M37b (d): siglas que não são lugar.
const NOISE = new Set(["fps", "uv", "spf", "iof", "cpf", "sus", "rg"]);
// M37b (e): separadores que colam candidatos ("Rio → São Paulo", "LATAM, Gol", "Galeão (GIG)").
const SEP = /\s*(?:→|->|–|—|,|;|\/|\(|\))\s*/;

/**
 * M37b: (c) frase comum fora; (e) parte candidatos colados; (d) ruído fora.
 * A regra (c) roda ANTES de partir: 2+ palavras sem maiúscula depois da primeira
 * ("Roupas leves", "Trajes de banho") não é nome.
 */
// M37c: palavra minúscula que não é artigo, preposição nem conector.
function isPlainWord(t: string): boolean {
  const n = normName(t);
  return /^\p{Ll}/u.test(t) && !!n && !STOP.has(n) && !CONNECTORS.has(n);
}
// Regra (c): 2+ palavras e nenhuma maiúscula depois da primeira.
function noUpperAfterFirst(toks: string[]): boolean {
  return toks.length > 1 &&
    !toks.slice(1).some((t) => /^\p{Lu}/u.test(t) && !NOISE.has(normName(t)) && !CONNECTORS.has(normName(t)));
}

export function refineCandidates(cands: string[]): string[] {
  const out: string[] = [];
  for (const c of cands) {
    const toks = c.trim().split(/\s+/);
    if (noUpperAfterFirst(toks)) continue;
    // M37c: frase em negrito não é nome — 2+ palavras minúsculas comuns depois da primeira
    // ("Seguradoras mais usadas por brasileiros na Europa", "Manaus ainda não está no catálogo curado do KINU").
    if (toks.slice(1).filter(isPlainWord).length >= 2) continue;
    for (const part of c.split(SEP)) {
      const p = part.trim();
      if (p.length < 2 || NOISE.has(normName(p))) continue;
      // M37c: pedaço que começa em minúscula ("código IATA: LIS") não é nome; a regra (c)
      // vale de novo para cada pedaço ("Ônibus executivo (Executivo Aeroporto)").
      if (!/^[\p{Lu}\d]/u.test(p)) continue;
      if (noUpperAfterFirst(p.split(/\s+/))) continue;
      out.push(p);
    }
  }
  return [...new Set(out)];
}

export function extractCandidates(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/\*\*([^*\n]{2,80})\*\*/g)) {
    // negrito que não começa com maiúscula ("**14h**", "**amanhã**") não é nome
    if (/^\p{Lu}/u.test(m[1].trim())) out.push(m[1]);
  }
  // Sequências com maiúscula (conectores permitidos no meio).
  const re = /(?<![\p{L}'’])(\p{Lu}[\p{L}'’]*(?:\s+(?:(?:de|da|do|das|dos|e|di|del|la|le|of|the)\s+)*\p{Lu}[\p{L}'’]*)*)/gu;
  for (const m of text.matchAll(re)) {
    const start = m.index ?? 0;
    const sentStart = isSentenceStart(text.slice(0, start));
    let toks = m[1].trim().split(/\s+/);
    // Siglas: caixa-alta pura.
    if (toks.length === 1 && /^[\p{Lu}]{2,}$/u.test(toks[0])) {
      const w = toks[0];
      if (w.length >= 5 || CAPS_OK.has(w)) continue;
      out.push(w);
      continue;
    }
    // Caixa-alta de palavra comum dentro da sequência ("Voo CONFIRMADO") não é nome.
    toks = toks.filter((t) => !(/^[\p{Lu}]{2,}$/u.test(t) && (t.length >= 5 || CAPS_OK.has(t))));
    // Início de frase: palavras comuns/conectores iniciais ("Fora do Caribe", "No Japão")
    // são só início de frase; o nome começa depois.
    if (sentStart) {
      while (toks.length > 1 && (STOP.has(normName(toks[0])) || COMMON.has(normName(toks[0])))) toks = toks.slice(1);
    }
    if (toks.length === 0) continue;
    // Palavra solta no início de frase (sem apóstrofo): não é nome.
    if (sentStart && toks.length === 1 && !/['’]/.test(toks[0])) continue;
    out.push(toks.join(" "));
  }
  const seen = new Set<string>();
  const res: string[] = [];
  for (const c of out) {
    const t = c.replace(/[.,;!?:]+$/, "").trim();
    const k = keyOf(t);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    res.push(t);
  }
  return res;
}

/**
 * @param reply   texto do MODELO
 * @param sources tudo que o modelo podia citar: bloco de catálogo, resultados de
 *                ferramenta, <trip_context>, lista de destinos, nomes do catálogo.
 * @param userTexts mensagens do usuário na conversa (eco conta como permitido).
 */
export function guardNames(reply: string, sources: string[], userTexts: string[]): GuardResult {
  const hay = " " + [...sources, ...userTexts].map(keyOf).join(" zzsep ") + " ";
  const flagged: string[] = [];
  for (const cand of refineCandidates(extractCandidates(reply))) {
    const ok = (c: string) => {
      const k = keyOf(c);
      if (!k) return true;
      if (k.split(" ").every((t) => COMMON.has(t))) return true;
      if (k.split(" ").every((t) => UTIL_TOKENS.has(t))) return true;
      if (hay.includes(" " + k + " ")) return true;
      // M37c: "Aeroporto de Lisboa", "Centro de Salvador" — palavra genérica + nome que está nas fontes.
      const ks = k.split(" ");
      return ks.length > 1 && GENERIC_HEAD.has(ks[0]) && hay.includes(" " + ks.slice(1).join(" ") + " ");
    };
    if (ok(cand)) continue;
    // "Fortaleza e Porto Seguro": se o conjunto não é um nome, confere cada lado.
    const parts = cand.split(/\s+e\s+/);
    if (parts.length > 1) {
      for (const p of parts) if (!ok(p) && !flagged.includes(p)) flagged.push(p);
    } else flagged.push(cand);
  }
  return { outcome: flagged.length === 0 ? "clean" : "marked", flagged };
}

/** Até 5 nomes de ≤40 caracteres — o que vai ao log e ao JSON da function. */
export function namesForOutput(flagged: string[]): string[] {
  return flagged.slice(0, 5).map((c) => c.slice(0, 40).trim());
}

/** Linha de log: sem lista em clean/error; marked traz n e ≤5 candidatos de ≤40 chars. */
export function guardLogLine(r: GuardResult | { outcome: "error" }): string {
  if (r.outcome === "clean" || r.outcome === "error") return `[m37-guard] outcome=${r.outcome}`;
  const g = r as GuardResult;
  return `[m37-guard] outcome=${g.outcome} n=${g.flagged.length} cands=${JSON.stringify(namesForOutput(g.flagged))}`;
}
