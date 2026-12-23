// M36a — painéis das visões dentro da conversa. Releem a viagem do store (Feito grava e redesenha); sem conta própria.
// M43a — cada painel é uma lista de blocos (src/lib/blocos.ts); aqui moram os corpos e o `PainelBlocos` que os monta.
import { useEffect, useState } from 'react';
import { updateTrip } from '@/lib/tripStore';
import { useViagem } from '@/hooks/useViagem';
import { HojeCard } from '@/components/hoje/HojeCard';
import { VISOES, checklistVisivel, type AbaDaViagem, type VisaoId } from '@/lib/visoes';
import { BLOCOS, COMPOSICOES_PRONTAS, blocosComDado, composicaoDeAbertura, type BlocoRef } from '@/lib/blocos';
import { ChecklistBlocks, DestinationRulesBlock } from '@/components/viagens/TripScopeBlocks';
import { EVT_PREP_OPENED, trackUmaVezPorDia } from '@/lib/usoEventos';
import { formatTileBRL } from '@/lib/tripScope';

export const PainelHoje = ({ tripId, agora }: { tripId: string; agora?: Date }) => {
  const trip = useViagem(tripId);
  if (!trip) return null;
  return <HojeCard trip={trip} agora={agora} embutido onOpen={() => {}} />;
};

export const PainelVoo = ({ tripId, agora }: { tripId: string; agora?: Date }) => {
  const trip = useViagem(tripId);
  if (!trip) return null;
  const dados = VISOES.voo.ler(trip, {}, agora ?? new Date());
  return (
    <div data-testid="bloco-voo" className="rounded-xl border border-border px-3 py-2 space-y-1">
      {(dados?.linhas ?? []).map((l, i) => <p key={i} className="text-sm text-foreground">{l}</p>)}
    </div>
  );
};

export const PainelOrcamento = ({ tripId, agora }: { tripId: string; agora?: Date }) => {
  const trip = useViagem(tripId);
  if (!trip) return null;
  const d = VISOES.orcamento.ler(trip, {}, agora ?? new Date());
  if (!d) return null;
  const linhas: [string, string][] = [
    ['Orçamento', formatTileBRL(d.budget)], ['Planejado (a confirmar)', formatTileBRL(d.planned)],
    ['Confirmado', formatTileBRL(d.confirmed)], ['Disponível', formatTileBRL(d.disponivel)],
  ];
  return (
    <div data-testid="bloco-orcamento_resumo" className="rounded-xl border border-border px-3 py-2 space-y-1">
      {linhas.map(([k, v]) => (
        <p key={k} className="flex justify-between text-sm text-foreground"><span>{k}</span><span className={`tabular-nums ${k === 'Disponível' && d.disponivel < 0 ? 'text-red-500' : ''}`}>{v}</span></p>
      ))}
      <p className="text-xs text-muted-foreground">{d.analise}</p>
    </div>
  );
};

/** M43a — as categorias do orçamento, que antes vinham dentro do resumo. Mesma leitura (razaoBreakdown). */
export const CorpoOrcamentoLinhas = ({ tripId, agora }: { tripId: string; agora?: Date }) => {
  const trip = useViagem(tripId);
  if (!trip) return null;
  const d = VISOES.orcamento.ler(trip, {}, agora ?? new Date());
  if (!d) return null;
  return (
    <div data-testid="bloco-orcamento_linhas" className="rounded-xl border border-border px-3 py-2 space-y-0.5">
      {d.categorias.map((c) => <p key={c.label} className="flex justify-between text-xs text-muted-foreground"><span>{c.label}</span><span className="tabular-nums">R$ {c.value.toLocaleString('pt-BR')}</span></p>)}
    </div>
  );
};

export const PainelDia = ({ tripId, dia, agora }: { tripId: string; dia?: number; agora?: Date }) => {
  const trip = useViagem(tripId);
  if (!trip) return null;
  const d = VISOES.dia.ler(trip, { dia }, agora ?? new Date());
  if (!d || !d.ok) return null;
  return (
    <ul data-testid="bloco-dia" className="rounded-xl border border-border px-3 py-2">
      {d.itens.map((it) => (
        <li key={it.id} data-testid="dia-item" className="min-h-[32px] py-1 text-sm break-words">
          <span className="text-muted-foreground tabular-nums">{it.time}</span>{' · '}<span className="text-foreground">{it.name}</span>
          {it.duracao ? <span className="text-muted-foreground"> · {it.duracao}</span> : null}
        </li>
      ))}
    </ul>
  );
};

/** M43a — regras do destino como bloco: o componente da aba, que já chega recolhido numa linha. */
export const CorpoRegrasDestino = ({ tripId }: { tripId: string }) => {
  const trip = useViagem(tripId);
  if (!trip) return null;
  return <DestinationRulesBlock rules={checklistVisivel(trip).rules} />;
};

/**
 * M42a/M43a — checklist como bloco. O mesmo componente da aba (categorias recolhidas, a primeira
 * incompleta aberta), com o toque de "feito" gravando pelo caminho normal.
 */
export const CorpoChecklist = ({ tripId, semCabecalho }: { tripId: string; semCabecalho?: boolean }) => {
  const trip = useViagem(tripId);
  if (!trip) return null;
  const { itens } = checklistVisivel(trip);
  if (itens.length === 0) return null;
  // Mesmo gesto da aba: inverte o `checked` do disco, não o da tela.
  const marcar = (itemId: string) => {
    updateTrip(tripId, (t) => {
      const atual = { ...t };
      const item = Array.isArray(atual.checklist) ? atual.checklist.find((i: { id: string }) => i.id === itemId) : undefined;
      if (item) item.checked = !item.checked;
      return atual;
    });
  };
  return (
    <div data-testid="bloco-checklist">
      {/* Com cabeçalho, a contagem já está na linha do bloco; sem ele, vai aqui. */}
      {semCabecalho && <p className="mb-1 text-xs text-muted-foreground" data-testid="prep-contador">Checklist · {itens.filter((i) => i.checked).length} de {itens.length} prontos</p>}
      <ChecklistBlocks items={itens} onToggle={marcar} />
    </div>
  );
};

type CorpoProps = { tripId: string; agora?: Date; dia?: number; semCabecalho?: boolean };
const CORPOS: Record<BlocoRef['tipo'], ((p: CorpoProps) => JSX.Element | null) | null> = {
  hoje: PainelHoje,
  voo: PainelVoo,
  orcamento_resumo: PainelOrcamento,
  orcamento_linhas: CorpoOrcamentoLinhas,
  dia: PainelDia,
  prontidao: null,
  regras_destino: CorpoRegrasDestino,
  checklist: CorpoChecklist,
};

/** Cabeçalho de um bloco recolhido: ícone · título · a linha do dado · seta. */
const BlocoRecolhivel = ({ refBloco, linha, abertoDeInicio, children }: { refBloco: BlocoRef; linha: string; abertoDeInicio: boolean; children: React.ReactNode }) => {
  const def = BLOCOS[refBloco.tipo];
  const [aberto, setAberto] = useState(abertoDeInicio);
  const abre = def.forma === 'corpo';
  return (
    <div data-testid={`bloco-linha-${refBloco.tipo}`}>
      <button
        type="button" disabled={!abre} aria-expanded={abre ? aberto : undefined} onClick={() => setAberto((v) => !v)}
        className="w-full min-h-[44px] flex items-center gap-2 rounded-xl border border-border px-3 py-2 text-left"
      >
        <span className="text-sm" aria-hidden>{def.icone}</span>
        <span className="flex-1 min-w-0">
          <span className="block text-sm text-foreground">{def.titulo}</span>
          {/* Aberto, o corpo já mostra o que a linha resume: a linha só aparece com o bloco recolhido. */}
          {!(abre && aberto) && <span className="block text-xs text-muted-foreground break-words">{linha}</span>}
        </span>
        {abre && <span className={`text-muted-foreground transition-transform ${aberto ? 'rotate-90' : ''}`} aria-hidden>›</span>}
      </button>
      {abre && aberto && <div className="mt-1">{children}</div>}
    </div>
  );
};

/**
 * M43a — monta um painel a partir de uma lista de blocos.
 *
 * `visao` dita uma composição pronta: o texto da mensagem já é a linha do primeiro bloco, então ele
 * chega aberto e sem cabeçalho, e os seguintes vêm recolhidos. Sem `visao` (composição livre, M43b)
 * todos têm cabeçalho e só o primeiro abre. Bloco sem dado nesta viagem não aparece.
 */
export const PainelBlocos = ({ tripId, agora, dia, visao, blocos, abertura, onAbrirAba }: {
  tripId: string; agora?: Date; dia?: number; visao?: VisaoId; blocos?: BlocoRef[];
  /** M43c: a composição de entrada, escolhida por regra; chega recolhida para caber num olhar (só o dia de hoje abre). */
  abertura?: boolean;
  onAbrirAba?: (aba: AbaDaViagem) => void;
}) => {
  const trip = useViagem(tripId);
  const pronta = visao ? COMPOSICOES_PRONTAS[visao] : null;
  const agoraV = agora ?? new Date();
  const vivos = !trip ? [] : abertura ? composicaoDeAbertura(trip, agoraV) : blocosComDado(pronta ? pronta.blocos({ dia }) : (blocos ?? []), trip, agoraV);
  const preparou = vivos.some((b) => b.tipo === 'checklist');
  useEffect(() => {
    // Régua do beta: "se preparou" pela conversa = o checklist chegou à tela, em qualquer composição.
    if (preparou) trackUmaVezPorDia(EVT_PREP_OPENED, String(tripId), 'conversa', {}, agora ?? new Date());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a guarda é por dia; `agora` só existe em teste.
  }, [tripId, preparou]);
  if (!trip) return null;
  // Numa composição livre abre o primeiro bloco que TEM o que abrir (uma linha solta não conta).
  const primeiroQueAbre = vivos.findIndex((b) => BLOCOS[b.tipo].forma === 'corpo');
  return (
    <div data-testid={abertura ? 'painel-abertura' : visao ? `painel-${visao}` : 'painel-composto'} className="mt-2 space-y-2">
      {vivos.map((b, i) => {
        const def = BLOCOS[b.tipo];
        const Corpo = CORPOS[b.tipo];
        // `semCabecalho` só vale em composição pronta: numa livre, todo bloco que abre tem cabeçalho.
        const direto = def.forma === 'proprio' || (pronta !== null && (i === 0 || b.semCabecalho === true));
        const corpo = Corpo ? <Corpo tripId={tripId} agora={agora} dia={b.dia} semCabecalho={direto} /> : null;
        const chave = `${b.tipo}:${b.dia ?? ''}`;
        if (direto) return <div key={chave}>{corpo}</div>;
        return (
          <BlocoRecolhivel key={chave} refBloco={b} linha={def.linha(trip, b, agoraV) ?? ''} abertoDeInicio={!pronta && (abertura ? b.tipo === 'hoje' : i === primeiroQueAbre)}>
            {corpo}
          </BlocoRecolhivel>
        );
      })}
      {pronta?.aba && onAbrirAba && (
        <button type="button" onClick={() => onAbrirAba(pronta.aba!)} className="min-h-[44px] text-sm text-primary">{pronta.rotuloAba}</button>
      )}
    </div>
  );
};
