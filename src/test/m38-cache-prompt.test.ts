// M38 — cache de prompt no kinu-ai. A function roda no Deno e não é exercitada aqui:
// este teste lê o fonte (como m36e-hora-fila e m37b-guarda-marca) e trava o contrato.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const src = readFileSync('supabase/functions/kinu-ai/index.ts', 'utf8');

describe('M38 — cache de prompt', () => {
  it('o bloco fixo não leva catálogo, roteiro nem emergência (senão o cache nunca acerta)', () => {
    const m = src.match(/const systemStatic = (.*);/);
    expect(m).not.toBeNull();
    expect(m![1]).toContain('dateLine');
    expect(m![1]).toContain('KINU_SYSTEM_PROMPT');
    expect(m![1]).toContain('ACCOUNT_RULES');
    expect(m![1]).not.toMatch(/catalogBlock|itineraryBlock|contextStr|gate\.block|message/);
  });

  it('a ordem do texto é a de antes: fixo, depois catálogo + roteiro (+ emergência)', () => {
    expect(src).toContain('let systemDynamic = catalogBlock + itineraryBlock;');
    expect(src).toContain('const systemPrompt = systemStatic + systemDynamic;');
  });

  it('os dois blocos levam cache_control efêmero; o variável só entra se tiver texto', () => {
    expect(src).toContain('{ type: "text", text: systemStatic, cache_control: { type: "ephemeral" } }');
    expect(src).toContain('if (systemDynamic.trim().length > 0)');
    expect(src).toContain('{ type: "text", text: systemDynamic.trim(), cache_control: { type: "ephemeral" } }');
  });

  it('plano B: 400 com cache repete UMA vez sem cache, e a conversa não cai', () => {
    expect(src).toContain('system: useCache ? systemBlocks : systemPrompt,');
    expect(src).toContain('if (!response.ok && response.status === 400 && cacheOn)');
    expect(src).toContain('response = await callModel(false);');
  });

  it('mede por chamada, só com números (sem texto do usuário nem da resposta)', () => {
    const linha = src.split('\n').find((l) => l.includes('console.log(`[m38-cache]'));
    expect(linha).toBeDefined();
    expect(linha).toContain('cache_creation_input_tokens');
    expect(linha).toContain('cache_read_input_tokens');
    expect(linha).not.toMatch(/message|assistantMessage|userContent/);
  });

  it('a data do prompt é só o dia (sem hora), para o bloco fixo valer o dia inteiro', () => {
    const fmt = src.match(/const fmt = new Intl\.DateTimeFormat\('pt-BR', \{([^}]*)\}/);
    expect(fmt).not.toBeNull();
    expect(fmt![1]).not.toMatch(/hour|minute|second/);
  });
});
