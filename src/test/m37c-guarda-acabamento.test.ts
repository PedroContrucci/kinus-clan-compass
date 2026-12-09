// M37c — acabamento da guarda de nomes, a partir da bateria de 09/12 (holdout da M37b).
// Os CANDIDATOS vêm do log real de produção (`[m37-guard]`, 09/12 10:47–10:51Z).
// Os TRECHOS foram RECONSTRUÍDOS: o texto copiado da tela perde o negrito.
import { describe, it, expect } from 'vitest';
import { guardNames, namesForOutput, refineCandidates } from '../../supabase/functions/_shared/nameGuard';

const FONTES = ['Lisboa', 'Salvador', 'Rio de Janeiro', 'Pelourinho', 'Clube de Fado'];
const marca = (resposta: string, usuario: string[] = []) => guardNames(resposta, FONTES, usuario).flagged;

describe('M37c — ruído que aparecia na linha "não verificado pelo KINU"', () => {
  it('aeroporto de Lisboa: marca o nome e a sigla, não "código IATA: LIS" nem "IATA"', () => {
    const f = marca('Lisboa tem apenas um aeroporto internacional, o **Aeroporto Humberto Delgado (código IATA: LIS)** — então não tem escolha.\n- **Metrô (Linha Vermelha)** — a opção mais barata\n- **Aerobus** — ônibus turístico');
    expect(f).toContain('Aeroporto Humberto Delgado');
    expect(f).toContain('LIS');
    expect(f).toContain('Linha Vermelha');
    expect(f).toContain('Aerobus');
    expect(f).not.toContain('código IATA: LIS');
    expect(f).not.toContain('IATA');
  });

  it('seguro viagem: marca as seguradoras, não o título em negrito', () => {
    const f = marca('📱 **Seguradoras mais usadas por brasileiros na Europa:**\n- **Assistcard** — boa cobertura\n- **Allianz Travel** — sólida\n- **Tokio Marine** — ótimo custo-benefício\n- **AXA Assistance** — popular');
    expect(f).toEqual(expect.arrayContaining(['Assistcard', 'Allianz Travel', 'Tokio Marine', 'AXA Assistance']));
    expect(f.some((x) => x.startsWith('Seguradoras'))).toBe(false);
  });

  it('ônibus de Salvador: marca "Executivo Aeroporto" e a sigla, não "Ônibus executivo"', () => {
    const f = marca('✈️ Do **Aeroporto de Salvador (SSA)** até o Pelourinho:\n🚌 **Ônibus executivo (Executivo Aeroporto)**\n- Passa pelo Centro Histórico', ['como vou do aeroporto de Salvador até o Pelourinho?']);
    expect(f).toContain('Executivo Aeroporto');
    expect(f).toContain('SSA');
    expect(f).not.toContain('Ônibus executivo');
  });

  it('Manaus: marca os lugares citados de memória, não a frase em negrito', () => {
    const f = marca('**Manaus ainda não está no catálogo curado do KINU**, então não tenho recomendações verificadas.\n- **Encontro das Águas** (Rio Negro + Solimões) — fenômeno único\n- **Teatro Amazonas** — por fora já vale\n- **Mercado Adolpho Lisboa** — o mercadão', ['o que fazer em Manaus em 3 dias?']);
    expect(f).toEqual(expect.arrayContaining(['Encontro das Águas', 'Teatro Amazonas', 'Mercado Adolpho Lisboa']));
    expect(f.some((x) => x.startsWith('Manaus'))).toBe(false);
  });

  it('passaporte: "Registre" depois de 1️⃣ é início de frase; a polícia e o documento de memória seguem marcados', () => {
    const f = marca('Calma, estou aqui pra ajudar. 🙏\n\n1️⃣ **Registre o boletim de ocorrência primeiro**\n- Vá a qualquer esquadra da **PSP (Polícia de Segurança Pública)**\n\n3️⃣ O que o consulado emite:\n- **Documento de Emergência de Viagem (DEV)** — permite embarcar', ['perdi meu passaporte em Lisboa, o que eu faço?']);
    expect(f).not.toContain('Registre');
    expect(f).toEqual(expect.arrayContaining(['PSP', 'Polícia de Segurança Pública', 'Documento de Emergência de Viagem', 'DEV']));
  });

  it('"Aeroporto de Lisboa" é referência genérica; "Aeroporto do Galeão" continua marcado', () => {
    expect(marca('Dá para comprar direto no **Aeroporto de Lisboa (LIS)**.')).toEqual(['LIS']);
    expect(marca('O transfer sai do Aeroporto do Galeão.')).toContain('Aeroporto do Galeão');
  });

  it('a lista de saída não leva espaço sobrando depois do corte em 40 caracteres', () => {
    for (const n of namesForOutput(['Seguradoras mais usadas por brasileiros na Europa', 'Assistcard'])) expect(n).toBe(n.trim());
  });

  it('nome próprio longo com preposições continua sendo candidato', () => {
    expect(refineCandidates(['Documento de Emergência de Viagem', 'Parque Zoobotânico Getúlio Vargas'])).toEqual(['Documento de Emergência de Viagem', 'Parque Zoobotânico Getúlio Vargas']);
  });
});
