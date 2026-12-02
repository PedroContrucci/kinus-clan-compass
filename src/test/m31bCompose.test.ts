import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { COMPOR_TOOL, buildComposeSystem, buildComposeUser, validateComposition } from '../../supabase/functions/kinu-ai/compose';
import { CATALOG } from '../../supabase/functions/kinu-ai/catalog';

const nomes = (c: string) => CATALOG[c].items.map((i) => i.name);
const MAAT = 'MAAT — Museu de Arte, Arquitetura e Tecnologia';

describe('M31b buildComposeSystem', () => {
  for (const [cidade, lugar] of [['Rio de Janeiro', 'Bar do David'], ['Lisboa', 'Mosteiro dos Jerónimos']] as const) {
    it(cidade, () => {
      const s = buildComposeSystem(cidade, nomes(cidade).map((n) => `- ${n}`).join('\n'));
      for (let n = 1; n <= 9; n++) expect(s).toContain(`\n${n}. `);
      expect(s).toContain(lugar);
      expect(s).toContain(`CATÁLOGO — ${cidade}`);
      const chat = readFileSync(resolve(__dirname, '../../supabase/functions/kinu-ai/index.ts'), 'utf8');
      const linhaChat = chat.split('\n')[22];
      expect(s).not.toContain(linhaChat.slice(0, 60));
    });
  }
  it('buildComposeUser', () => {
    expect(buildComposeUser('F')).toBe('F');
    expect(buildComposeUser('F', 'x')).toBe('F\n\nPEDIDO DO VIAJANTE: x');
  });
});

describe('M31b validateComposition', () => {
  const lis = nomes('Lisboa');
  it('regras', () => {
    const r = validateComposition([
      { data: '2027-01-11', itens: [
        { hora: '15:00', nome: 'Mosteiro dos Jerónimos' },
        { hora: '10:00', nome: 'mosteiro dos jeronimos ' },
        { hora: '11:00', nome: 'MAAT' },
        { hora: '12:00', nome: 'Lugar Inventado' },
        { hora: '9h', nome: MAAT },
      ] },
      { data: '2027-01-12', itens: [{ hora: '09:00', nome: 'Mosteiro dos Jerónimos' }, { hora: '08:30', nome: MAAT }] },
    ], lis);
    expect(r.dias[0].itens).toEqual([{ hora: "15:00", nome: "Mosteiro dos Jerónimos" }]);
    expect(r.dias[1].itens).toEqual([{ hora: '08:30', nome: MAAT }]);
    expect(r.descartados.map((d) => d.motivo).sort()).toEqual(['fora_do_catalogo', 'fora_do_catalogo', 'hora_invalida', 'repetido', 'repetido'].sort());
  });
  it('exato passa e ordena', () => {
    const r = validateComposition([{ data: 'd', itens: [{ hora: '14:00', nome: MAAT }, { hora: '09:00', nome: 'Mosteiro dos Jerónimos' }] }], lis);
    expect(r.dias[0].itens.map((i) => i.hora)).toEqual(['09:00', '14:00']);
    expect(r.descartados).toEqual([]);
  });
});

describe('M31b COMPOR_TOOL', () => {
  it('sem texto livre além de nome', () => {
    const strings: string[] = [];
    const walk = (o: any, k = '') => {
      if (o?.type === 'string') strings.push(k);
      if (o?.properties) for (const [kk, v] of Object.entries(o.properties)) walk(v, kk);
      if (o?.items) walk(o.items, k);
    };
    walk(COMPOR_TOOL.input_schema);
    expect(strings.sort()).toEqual(['data', 'hora', 'nome']);
    expect(COMPOR_TOOL.name).toBe('compor_roteiro');
  });
});
