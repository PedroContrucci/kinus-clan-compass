// M36a — painéis das visões dentro da conversa. Releem a viagem do store (Feito grava e redesenha); sem conta própria.
import { useEffect, useState } from 'react';
import { getTrip, subscribeTrips } from '@/lib/tripStore';
import { HojeCard } from '@/components/hoje/HojeCard';
import { VISOES } from '@/lib/visoes';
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
