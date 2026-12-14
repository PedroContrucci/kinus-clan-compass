// M40a — PDF: a alternativa é impressa sob o item ("ou: …") e a opção do dia no fim do dia; nenhuma entra como item.
import { describe, it, expect, vi } from 'vitest';

const pdfTexts = vi.hoisted(() => [] as string[]);
vi.mock('jspdf', () => {
  class FakePdf {
    constructor() {
      const proxy: unknown = new Proxy(this, {
        get(_t, p) {
          if (p === 'then') return undefined;
          if (p === 'internal') return { pageSize: { getWidth: () => 210, getHeight: () => 297, width: 210, height: 297 }, getNumberOfPages: () => 1 };
          if (p === 'text') return (t: unknown) => { pdfTexts.push(Array.isArray(t) ? t.join(' ') : String(t)); return proxy; };
          if (p === 'getTextWidth') return (t: unknown) => String(t).length * 2;
          if (p === 'splitTextToSize') return (t: unknown) => [String(t)];
          if (p === 'getNumberOfPages' || p === 'getFontSize') return () => 1;
          return () => proxy;
        },
      });
      return proxy as FakePdf;
    }
  }
  return { default: FakePdf, jsPDF: FakePdf };
});
vi.mock('qrcode', () => ({ default: { toDataURL: async () => '' } }));

import { exportTripPDF } from '@/lib/tripPdfExport';

const act = (id: string, name: string, category: string, time: string, extra: Record<string, unknown> = {}) => ({
  id: `day-1-${id}`, name, category, type: category, time, status: 'planned', description: '', cost: 0, location: '', ...extra,
});

const run = async (trip: unknown) => {
  vi.stubGlobal('fetch', async () => { throw new Error('offline'); });
  vi.stubGlobal('Image', class { onerror?: () => void; onload?: () => void; set src(_u: string) { setTimeout(() => this.onerror?.(), 0); } });
  pdfTexts.length = 0;
  await expect(exportTripPDF(trip as never)).resolves.toBeUndefined();
  vi.unstubAllGlobals();
  return [...pdfTexts];
};

const base = {
  id: 'm40a', destination: 'Lisboa', origin: 'São Paulo', startDate: '2027-01-11', endDate: '2027-01-15',
  travelers: { adults: 2, children: 0 }, status: 'draft',
};

describe('M40a — PDF', () => {
  it('1. "ou: …" sai logo abaixo do item principal; a opção do dia sai depois dos itens; nada vira item', async () => {
    const texts = await run({
      ...base,
      opcoesImportadas: [{ nome: 'Ramiro', nomeCatalogo: 'Cervejaria Ramiro', catalogId: 'lis-ramiro', custoRef: 800, data: '2027-01-12', periodo: 'jantar' }],
      days: [{
        day: 2, date: '2027-01-12', title: 'Parque das Nações',
        activities: [
          act('lis2-pavilhao', 'Pavilhão do Conhecimento', 'passeio', '10:00'),
          act('lis-oceanario', 'Oceanário de Lisboa', 'passeio', '14:30', { alternativas: [{ nome: 'Jardim Zoológico de Lisboa' }, { nome: 'Gulbenkian', nomeCatalogo: 'Museu Calouste Gulbenkian', custoRef: 120 }] }),
        ],
      }],
    });
    const iOce = texts.indexOf('Oceanário de Lisboa');
    expect(iOce).toBeGreaterThanOrEqual(0);
    const depois = texts.slice(iOce + 1, iOce + 6);
    expect(depois).toContain('ou: Jardim Zoológico de Lisboa');
    expect(depois).toContain('ou: Museu Calouste Gulbenkian · ~R$ 120, não somado');
    const iOp = texts.indexOf('Opção para o jantar: Cervejaria Ramiro · ~R$ 800, não somado');
    expect(iOp).toBeGreaterThan(iOce);
    // a alternativa nunca é impressa como nome de item
    expect(texts).not.toContain('Cervejaria Ramiro');
    expect(texts).not.toContain('Museu Calouste Gulbenkian');
  });

  it('2. viagem sem alternativa: nenhuma linha "ou:" nem "Opção"', async () => {
    const texts = await run({
      ...base,
      days: [{ day: 2, date: '2027-01-12', title: 'Parque das Nações', activities: [act('lis-oceanario', 'Oceanário de Lisboa', 'passeio', '14:30')] }],
    });
    expect(texts.some((t) => /^ou: |^Opção /.test(t))).toBe(false);
  });

  it('3. opção de outro dia não vaza para este', async () => {
    const texts = await run({
      ...base,
      opcoesImportadas: [{ nome: 'Honorato', data: '2027-01-14', periodo: 'jantar' }],
      days: [{ day: 2, date: '2027-01-12', title: 'Parque das Nações', activities: [act('lis-oceanario', 'Oceanário de Lisboa', 'passeio', '14:30')] }],
    });
    expect(texts.some((t) => /Honorato/.test(t))).toBe(false);
  });
});
