// Página de privacidade, versão 2 (15/12): o texto tem de dizer o que o app faz.
// Cada frase conferida aqui foi verificada no código ou nos bancos no diagnóstico de LGPD.
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Privacidade, { PRIVACIDADE_VERSAO, PRIVACIDADE_DATA } from '@/pages/Privacidade';

const texto = () => {
  render(<MemoryRouter><Privacidade /></MemoryRouter>);
  return document.body.textContent ?? '';
};

describe('página de privacidade — versão 2', () => {
  it('mostra versão e data', () => {
    render(<MemoryRouter><Privacidade /></MemoryRouter>);
    expect(PRIVACIDADE_VERSAO).toBe('2');
    expect(screen.getByTestId('privacidade-versao').textContent).toBe(
      `Versão 2 · atualizada em ${PRIVACIDADE_DATA}`,
    );
  });

  it('declara o registro de uso, o Clã e o acompanhamento por testador', () => {
    const t = texto();
    expect(t).toContain('Um registro do que você faz no app');
    expect(t).toContain('O que você publica no Clã');
    expect(t).toContain('o fundador acompanha o que cada testador conseguiu fazer no app');
  });

  it('não diz mais que guarda as conversas', () => {
    const t = texto();
    expect(t).not.toContain('Conversas com o KINU AI;');
    expect(t).toContain('Não guardamos suas conversas com o KINU AI');
  });

  it('diz onde os dados ficam, inclusive fora do Brasil', () => {
    const t = texto();
    expect(t).toContain('em um banco de dados no Brasil (São Paulo)');
    expect(t).toContain('em um banco de dados na Europa');
    expect(t).toContain('Estes serviços processam dados fora do Brasil.');
  });

  it('lista quem recebe dados', () => {
    const t = texto();
    for (const nome of ['Anthropic', 'Google e OpenStreetMap', 'Travelpayouts', 'Resend e CallMeBot',
      'OpenWeather, Unsplash, Viator', 'Supabase, Lovable e Cloudflare']) {
      expect(t).toContain(nome);
    }
    expect(t).toContain('idade das crianças, orçamento e roteiro');
    expect(t).toContain('o roteiro que você colar para importar');
  });

  it('declara o que roda em toda página: código de parceiro, contagem de visitas e comissão', () => {
    const t = texto();
    expect(t).toContain('um código da Travelpayouts roda nas páginas do app');
    expect(t).toContain('A Cloudflare também conta as visitas às páginas');
    expect(t).toContain('o KINU pode receber uma comissão');
  });

  it('descreve a exclusão como ela funciona e os outros direitos', () => {
    const t = texto();
    expect(t).toContain('seus votos e reações no Clã');
    expect(t).toContain('continuam disponíveis, sem nenhuma ligação com você');
    expect(t).not.toContain('todos os seus dados');
    expect(t).toContain('Ver, corrigir ou receber uma cópia dos seus dados');
  });

  it('fala de prazo e de crianças', () => {
    const t = texto();
    expect(t).toContain('Hoje não há prazo automático de expiração.');
    expect(t).toContain('A conta do KINU é para maiores de 18 anos.');
  });
});
