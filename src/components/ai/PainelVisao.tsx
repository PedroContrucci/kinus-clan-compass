// M36a — painéis das visões dentro da conversa. Releem a viagem do store (Feito grava e redesenha); sem conta própria.
import { useEffect, useState } from 'react';
import { getTrip, subscribeTrips, updateTrip } from '@/lib/tripStore';
import { HojeCard } from '@/components/hoje/HojeCard';
import { VISOES, checklistVisivel, type AbaDaViagem } from '@/lib/visoes';
import { ChecklistBlocks, DestinationRulesBlock } from '@/components/viagens/TripScopeBlocks';
import { EVT_PREP_OPENED, trackUmaVezPorDia } from '@/lib/usoEventos';
import { formatTileBRL } from '@/lib/tripScope';

function useViagem(tripId: string) {
  const [trip, setTrip] = useState(() => getTrip(tripId));
  useEffect(() => {
    setTrip(getTrip(tripId));
    return subscribeTrips(() => setTrip(getTrip(tripId)));
  }, [tripId]);
  return trip;
}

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
    <div data-testid="painel-voo" className="mt-2 rounded-xl border border-border px-3 py-2 space-y-1">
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
    <div data-testid="painel-orcamento" className="mt-2 rounded-xl border border-border px-3 py-2 space-y-1">
      {linhas.map(([k, v]) => (
        <p key={k} className="flex justify-between text-sm text-foreground"><span>{k}</span><span className={`tabular-nums ${k === 'Disponível' && d.disponivel < 0 ? 'text-red-500' : ''}`}>{v}</span></p>
      ))}
      <div className="border-t border-border pt-1 space-y-0.5">
        {d.categorias.map((c) => <p key={c.label} className="flex justify-between text-xs text-muted-foreground"><span>{c.label}</span><span className="tabular-nums">R$ {c.value.toLocaleString('pt-BR')}</span></p>)}
      </div>
      <p className="text-xs text-muted-foreground">{d.analise}</p>
    </div>
  );
};

export const PainelDia = ({ tripId, dia, agora }: { tripId: string; dia?: number; agora?: Date }) => {
  const trip = useViagem(tripId);
  if (!trip) return null;
  const d = VISOES.dia.ler(trip, { dia }, agora ?? new Date());
  if (!d || !d.ok) return null;
  return (
    <ul data-testid="painel-dia" className="mt-2 rounded-xl border border-border px-3 py-2">
      {d.itens.map((it) => (
        <li key={it.id} data-testid="dia-item" className="min-h-[32px] py-1 text-sm break-words">
          <span className="text-muted-foreground tabular-nums">{it.time}</span>{' · '}<span className="text-foreground">{it.name}</span>
          {it.duracao ? <span className="text-muted-foreground"> · {it.duracao}</span> : null}
        </li>
      ))}
    </ul>
  );
};

/**
 * M42a — preparação na conversa. Os mesmos blocos da aba (regras do destino, checklist por categoria),
 * com o toque de "feito" gravando pelo caminho normal. Bagagem e guia ficam na aba.
 */
export const PainelPreparacao = ({ tripId, agora, onAbrirAba }: { tripId: string; agora?: Date; onAbrirAba?: (aba: AbaDaViagem) => void }) => {
  const trip = useViagem(tripId);
  const existe = Boolean(trip);
  useEffect(() => {
    if (existe) trackUmaVezPorDia(EVT_PREP_OPENED, String(tripId), 'conversa', {}, agora ?? new Date());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a guarda é por dia; `agora` só existe em teste.
  }, [tripId, existe]);
  if (!trip) return null;
  const d = VISOES.preparacao.ler(trip, {}, agora ?? new Date());
  if (!d) return null;
  const { rules, itens } = checklistVisivel(trip);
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
    <div data-testid="painel-preparacao" className="mt-2 space-y-2">
      <div className="rounded-xl border border-border px-3 py-2">
        <p className="flex justify-between text-sm text-foreground"><span>Prontidão</span><span className="tabular-nums">{d.pct}%</span></p>
        <p className="text-xs text-muted-foreground">{d.done} de {d.total} {d.total === 1 ? 'reserva confirmada' : 'reservas confirmadas'} · voo, hotel e o que exige reserva</p>
      </div>
      <DestinationRulesBlock rules={rules} />
      {itens.length > 0 && (
        <div>
          <p className="mb-1 text-xs text-muted-foreground" data-testid="prep-contador">Checklist · {d.prontos} de {d.itens} prontos</p>
          <ChecklistBlocks items={itens} onToggle={marcar} />
        </div>
      )}
      {onAbrirAba && (
        <button type="button" onClick={() => onAbrirAba('preparacao')} className="min-h-[44px] text-sm text-primary">Abrir a preparação completa</button>
      )}
    </div>
  );
};

