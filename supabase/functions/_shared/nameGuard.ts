// supabase/functions/_shared/nameGuard.ts
// M37 — guarda de nomes próprios na saída do kinu-ai. MODO SOMBRA: só mede.
// Extrai candidatos a nome próprio do texto do MODELO e confere contra as fontes
// que o modelo tinha (catálogo, <trip_context>, resultado de ferramenta, mensagens
// do usuário). Não chama modelo, não altera resposta, não lança.
// Sem imports (roda no Node/vitest e no Deno).
//
// Limite conhecido: confere NOME, não FATO. Nome permitido em lugar errado
// ("filial da Confeitaria Colombo no Santos Dumont") passa.

export type GuardOutcome = "clean" | "flagged" | "flagged_multi";

export interface GuardResult {
  outcome: GuardOutcome;
  /** Candidatos acusados, distintos, na ordem do texto. */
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
const CAPS_OK = new Set(["KINU", "EUA", "OK", "NAO", "DIA", "SEM", "SIM", "USD", "BRL", "EUR", "GPS", "PIX", "UTC", "VISA", "TUDO", "PDF", "SMS", "WIFI", "ATM"]);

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
  return /(^|[.!?…:]\s+|\n\s*)(?:[*_"“(]|\p{Extended_Pictographic}|️|\s)*(?:(?:[-•]|\d+[.)])\s*)?(?:[*_"“(]|\p{Extended_Pictographic}|️|\s)*$/u.test(raw);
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
  for (const cand of extractCandidates(reply)) {
    const ok = (c: string) => {
      const k = keyOf(c);
      if (!k) return true;
      if (k.split(" ").every((t) => COMMON.has(t))) return true;
      return hay.includes(" " + k + " ");
    };
    if (ok(cand)) continue;
    // "Fortaleza e Porto Seguro": se o conjunto não é um nome, confere cada lado.
    const parts = cand.split(/\s+e\s+/);
    if (parts.length > 1) {
      for (const p of parts) if (!ok(p) && !flagged.includes(p)) flagged.push(p);
    } else flagged.push(cand);
  }
  return { outcome: flagged.length === 0 ? "clean" : flagged.length === 1 ? "flagged" : "flagged_multi", flagged };
}

/** Linha de log da sombra: sem lista em clean; ≤5 candidatos de ≤40 chars. */
export function shadowLogLine(r: GuardResult | { outcome: "error" }): string {
  if (r.outcome === "clean" || r.outcome === "error") return `[m37-shadow] outcome=${r.outcome}`;
  const g = r as GuardResult;
  return `[m37-shadow] outcome=${g.outcome} n=${g.flagged.length} cands=${JSON.stringify(g.flagged.slice(0, 5).map((c) => c.slice(0, 40)))}`;
}
